import crypto from 'crypto';
import mongoose from 'mongoose';
import * as XLSX from 'xlsx';
import { AttendanceStatus } from '@garment/shared';
import { AttendanceModel } from '../models/Attendance';
import { AttendanceUploadModel } from '../models/AttendanceUpload';
import { AppSettingsModel } from '../models/AppSettings';
import { EmployeeModel } from '../models/Employee';
import { AuthenticatedUser } from '../middleware/auth';

export interface RawAttendanceImportRow {
  employeeId?: string;
  biometricId?: string;
  date?: string;
  attendanceDate?: string;
  checkIn?: string;
  checkInTime?: string;
  checkOut?: string;
  checkOutTime?: string;
  status?: string;
  notes?: string;
  totalWorkingHours?: number;
  durationMinutes?: number;
  tDuration?: string | number;
}

export interface RawSmartOfficePunch {
  employeeId?: string;
  biometricId?: string;
  punchDateTime: string;
}

export async function ensureSmartOfficeSyncKey(): Promise<string> {
  let settings = await AppSettingsModel.findOne({ key: 'default' });
  if (!settings) {
    settings = await AppSettingsModel.create({ key: 'default' });
  }
  if (!settings.smartOfficeSyncKey) {
    settings.smartOfficeSyncKey = crypto.randomBytes(24).toString('hex');
    await settings.save();
  }
  return settings.smartOfficeSyncKey;
}

export function groupRawPunchesToDailyRows(
  punches: RawSmartOfficePunch[]
): RawAttendanceImportRow[] {
  const grouped = new Map<
    string,
    { employeeId?: string; biometricId?: string; dateKey: string; times: string[] }
  >();

  for (const p of punches) {
    const idKey = (p.employeeId || '').trim().toUpperCase() || `BIO:${(p.biometricId || '').trim()}`;
    if (!idKey || idKey === 'BIO:') continue;

    const match = String(p.punchDateTime || '')
      .trim()
      .match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
    let dateKey = '';
    let hhmm = '';

    if (match) {
      dateKey = match[1];
      hhmm = match[2];
    } else {
      const parsed = new Date(p.punchDateTime);
      if (Number.isNaN(parsed.getTime())) continue;
      dateKey = parsed.toISOString().slice(0, 10);
      hhmm = parsed.toISOString().slice(11, 16);
    }

    const bucketKey = `${idKey}|${dateKey}`;
    const bucket = grouped.get(bucketKey) || {
      employeeId: p.employeeId?.trim(),
      biometricId: p.biometricId?.trim(),
      dateKey,
      times: [],
    };
    bucket.times.push(hhmm);
    grouped.set(bucketKey, bucket);
  }

  return Array.from(grouped.values()).map((b) => {
    const sorted = [...b.times].sort();
    const checkInTime = sorted[0];
    const last = sorted[sorted.length - 1];
    const checkOutTime = sorted.length > 1 && last !== checkInTime ? last : undefined;
    return {
      employeeId: b.employeeId,
      biometricId: b.biometricId,
      attendanceDate: b.dateKey,
      checkInTime,
      checkOutTime,
    };
  });
}

export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const trimmed = String(timeStr).trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function calculateWorkingHours(checkIn?: string | null, checkOut?: string | null): number {
  const inMin = parseTimeToMinutes(checkIn);
  const outMin = parseTimeToMinutes(checkOut);
  if (inMin === null || outMin === null || outMin <= inMin) return 0;
  return Math.round(((outMin - inMin) / 60) * 100) / 100;
}

/**
 * Parses SmartOffice T-Duration / Duration values into decimal hours without
 * falling back to (OutTime - InTime) when SmartOffice provides a duration.
 * Supports: explicit totalWorkingHours (decimal hours), durationMinutes (int),
 * "HH:MM" / "HH:MM:SS" strings, or SmartOffice integer minute totals.
 */
export function parseSmartOfficeDurationHours(row: {
  totalWorkingHours?: number;
  durationMinutes?: number;
  tDuration?: string | number;
}): number | null {
  if (row.totalWorkingHours !== undefined && row.totalWorkingHours !== null) {
    const val = Number(row.totalWorkingHours);
    if (!Number.isNaN(val) && val >= 0) {
      return Math.min(24, Math.round(val * 100) / 100);
    }
  }

  if (row.durationMinutes !== undefined && row.durationMinutes !== null) {
    const mins = Number(row.durationMinutes);
    if (!Number.isNaN(mins) && mins >= 0) {
      return Math.min(24, Math.round((mins / 60) * 100) / 100);
    }
  }

  if (row.tDuration !== undefined && row.tDuration !== null && String(row.tDuration).trim() !== '') {
    const raw = String(row.tDuration).trim();
    const hhmmMatch = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (hhmmMatch) {
      const h = Number(hhmmMatch[1]);
      const m = Number(hhmmMatch[2]);
      const s = Number(hhmmMatch[3] || 0);
      return Math.min(24, Math.round((h + m / 60 + s / 3600) * 100) / 100);
    }

    const num = Number(raw);
    if (!Number.isNaN(num) && num >= 0) {
      // Decimal string like "8.5" represents hours; integer in SmartOffice DB represents minutes
      if (raw.includes('.') && num <= 24) {
        return Math.round(num * 100) / 100;
      }
      return Math.min(24, Math.round((num / 60) * 100) / 100);
    }
  }

  return null;
}

export function normalizeDateKey(raw?: unknown): string | null {
  if (!raw) return null;
  if (typeof raw === 'number') {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (!parsed) return null;
    const mm = String(parsed.m).padStart(2, '0');
    const dd = String(parsed.d).padStart(2, '0');
    return `${parsed.y}-${mm}-${dd}`;
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const ddmmyyyy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (ddmmyyyy) {
    const [, d, m, y] = ddmmyyyy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export function determineAttendanceStatus(params: {
  explicitStatus?: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  workingHours: number;
  shiftStartTime: string;
  lateGraceMinutes: number;
  halfDayThresholdHours: number;
}): AttendanceStatus {
  if (params.explicitStatus) {
    const normalized = params.explicitStatus.trim().toLowerCase();
    if (normalized === 'present' || normalized === 'p') return 'Present';
    if (normalized === 'absent' || normalized === 'a') return 'Absent';
    if (normalized === 'half day' || normalized === 'halfday' || normalized === 'hd') {
      return 'Half Day';
    }
    if (normalized === 'late' || normalized === 'l') return 'Late';
  }

  if (!params.checkInTime && !params.checkOutTime) {
    return 'Absent';
  }

  if (params.workingHours > 0 && params.workingHours < params.halfDayThresholdHours) {
    return 'Half Day';
  }

  const inMin = parseTimeToMinutes(params.checkInTime);
  const shiftStartMin = parseTimeToMinutes(params.shiftStartTime) ?? 9 * 60;
  if (inMin !== null && inMin > shiftStartMin + params.lateGraceMinutes) {
    return 'Late';
  }

  return 'Present';
}

export function parseAttendanceSpreadsheet(buffer: Buffer, fileName = ''): RawAttendanceImportRow[] {
  const isCsv = fileName.toLowerCase().endsWith('.csv');
  const workbook = isCsv
    ? XLSX.read(buffer.toString('utf8'), { type: 'string', raw: true })
    : XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  return rows.map((row) => {
    const normalizedKeys: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      normalizedKeys[k.toLowerCase().replace(/[\s_-]+/g, '')] = v;
    }
    return {
      employeeId: String(
        normalizedKeys.employeeid || normalizedKeys.empid || normalizedKeys.code || ''
      ).trim(),
      biometricId: String(
        normalizedKeys.biometricid || normalizedKeys.fingerprintid || ''
      ).trim(),
      attendanceDate: String(
        normalizedKeys.attendancedate || normalizedKeys.date || ''
      ).trim(),
      checkInTime: String(
        normalizedKeys.checkintime || normalizedKeys.checkin || normalizedKeys.intime || ''
      ).trim(),
      checkOutTime: String(
        normalizedKeys.checkouttime || normalizedKeys.checkout || normalizedKeys.outtime || ''
      ).trim(),
      status: String(normalizedKeys.status || normalizedKeys.attendancestatus || '').trim(),
      notes: String(normalizedKeys.notes || normalizedKeys.remark || '').trim(),
      tDuration: String(
        normalizedKeys.tduration ||
          normalizedKeys.totalduration ||
          normalizedKeys.duration ||
          normalizedKeys.workinghours ||
          ''
      ).trim() || undefined,
    };
  });
}

/**
 * Modular Attendance Import Service.
 * Ready for Phase 2 direct fingerprint machine integration (ZKTeco / eSSL / cloud webhook API)
 * as well as Phase 1 CSV / XLSX file uploads.
 */
export async function importAttendanceRecords(params: {
  rows: RawAttendanceImportRow[];
  fileName: string;
  source: 'CSV' | 'XLSX' | 'API';
  actor: AuthenticatedUser;
}) {
  let settings = await AppSettingsModel.findOne({ key: 'default' });
  if (!settings) {
    settings = await AppSettingsModel.create({ key: 'default' });
  }

  const employees = await EmployeeModel.find({});
  const byCode = new Map(employees.map((e) => [e.employeeId.toUpperCase(), e]));
  const byBiometric = new Map(
    employees.filter((e) => e.biometricId).map((e) => [String(e.biometricId).trim(), e])
  );

  const batch = await AttendanceUploadModel.create({
    fileName: params.fileName,
    source: params.source,
    uploadedBy: new mongoose.Types.ObjectId(params.actor.id),
    totalRecords: params.rows.length,
    importedCount: 0,
    updatedCount: 0,
    skippedDuplicates: 0,
    errorCount: 0,
    rowErrors: [],
  });

  let importedCount = 0;
  let updatedCount = 0;
  let skippedDuplicates = 0;
  const errors: string[] = [];

  for (let idx = 0; idx < params.rows.length; idx++) {
    const row = params.rows[idx];
    const rowNum = idx + 1;
    const empCodeRaw = (row.employeeId || '').trim().toUpperCase();
    const bioIdRaw = (row.biometricId || '').trim();

    const employee =
      (empCodeRaw ? byCode.get(empCodeRaw) : undefined) ||
      (bioIdRaw ? byBiometric.get(bioIdRaw) : undefined);

    if (!employee) {
      errors.push(`Row ${rowNum}: Employee not found (${empCodeRaw || bioIdRaw || 'empty ID'}).`);
      continue;
    }

    const dateKey = normalizeDateKey(row.attendanceDate || row.date);
    if (!dateKey) {
      errors.push(`Row ${rowNum} (${employee.employeeId}): Invalid or missing date.`);
      continue;
    }

    const checkInTime = (row.checkInTime || row.checkIn || '').trim() || null;
    const checkOutTime = (row.checkOutTime || row.checkOut || '').trim() || null;
    const providedDurationHours = parseSmartOfficeDurationHours(row);
    const workingHours =
      providedDurationHours !== null
        ? providedDurationHours
        : calculateWorkingHours(checkInTime, checkOutTime);
    const status = determineAttendanceStatus({
      explicitStatus: row.status,
      checkInTime,
      checkOutTime,
      workingHours,
      shiftStartTime: settings.shiftStartTime,
      lateGraceMinutes: settings.lateGraceMinutes,
      halfDayThresholdHours: settings.halfDayThresholdHours,
    });

    const existing = await AttendanceModel.findOne({ employee: employee._id, dateKey });
    if (existing) {
      // Allow live API sync (e.g. SmartOffice) to update same-day check-out punches & T-Duration,
      // while preserving any Admin manual overrides.
      if (params.source === 'API' && existing.source === 'Fingerprint Import') {
        const mergedIn =
          existing.checkInTime && checkInTime
            ? existing.checkInTime < checkInTime
              ? existing.checkInTime
              : checkInTime
            : checkInTime || existing.checkInTime || null;
        const mergedOut =
          existing.checkOutTime && checkOutTime
            ? existing.checkOutTime > checkOutTime
              ? existing.checkOutTime
              : checkOutTime
            : checkOutTime || existing.checkOutTime || null;

        const mergedHours =
          providedDurationHours !== null
            ? providedDurationHours
            : calculateWorkingHours(mergedIn, mergedOut);

        if (
          mergedIn !== existing.checkInTime ||
          mergedOut !== existing.checkOutTime ||
          mergedHours !== existing.totalWorkingHours
        ) {
          existing.checkInTime = mergedIn;
          existing.checkOutTime = mergedOut;
          existing.totalWorkingHours = mergedHours;
          existing.status = determineAttendanceStatus({
            explicitStatus: row.status,
            checkInTime: mergedIn,
            checkOutTime: mergedOut,
            workingHours: mergedHours,
            shiftStartTime: settings.shiftStartTime,
            lateGraceMinutes: settings.lateGraceMinutes,
            halfDayThresholdHours: settings.halfDayThresholdHours,
          });
          existing.uploadBatchId = batch._id;
          await existing.save();
          updatedCount += 1;
          continue;
        }
      }
      skippedDuplicates += 1;
      continue;
    }

    await AttendanceModel.create({
      employee: employee._id,
      employeeCode: employee.employeeId,
      attendanceDate: new Date(`${dateKey}T00:00:00.000Z`),
      dateKey,
      checkInTime,
      checkOutTime,
      status,
      totalWorkingHours: workingHours,
      source: 'Fingerprint Import',
      notes: row.notes || '',
      uploadedBy: new mongoose.Types.ObjectId(params.actor.id),
      uploadBatchId: batch._id,
    });
    importedCount += 1;
  }

  batch.importedCount = importedCount;
  batch.updatedCount = updatedCount;
  batch.skippedDuplicates = skippedDuplicates;
  batch.errorCount = errors.length;
  batch.rowErrors = errors.slice(0, 100);
  await batch.save();

  return batch;
}
