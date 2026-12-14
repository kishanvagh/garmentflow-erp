import fs from 'fs/promises';
import fsSync from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  MachineExtractedDataDTO,
  MachineExtractedDesignRow,
  MachineExtractedStitchRecord,
} from '@garment/shared';

const execFileAsync = promisify(execFile);

export interface OcrBox {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExtractedPhotoBundle {
  totalStitches: number | null;
  embTime: string;
  powerOnTime: string;
  stopTime: string;
  overallWorks: number | null;
  threadBreaks: number | null;
  designName: string;
  extractedData: MachineExtractedDataDTO;
}

const VISION_OCR_BIN = path.resolve(__dirname, '../../native/vision-ocr');
const VISION_OCR_SRC = path.resolve(__dirname, '../../native/vision-ocr.swift');

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function normalizeLabel(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function extractFirstTime(s: string): string {
  const m = s.match(/(\d{1,2}:\d{2}:\d{2})/);
  if (m) return m[1].padStart(8, '0');
  const m2 = s.match(/(\d{1,2}:\d{2})/);
  return m2 ? m2[1] : '';
}

function extractDateTimeRecord(s: string): string {
  const m = s.match(/(\d{2,4}[-/]\d{1,2}[-/]\d{1,2})\s+(\d{1,2}:\d{2}:\d{2})/);
  if (!m) return '';
  let datePart = m[1].replace(/\//g, '-');
  const parts = datePart.split('-');
  if (parts[0].length === 2) {
    datePart = `20${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
  }
  return `${datePart} ${m[2].padStart(8, '0')}`;
}

function parseLeadingInt(s: string): number | null {
  const cleaned = s.replace(/,/g, '').trim();
  const m = cleaned.match(/^(\d+)/);
  if (!m) return null;
  const val = Number(m[1]);
  return Number.isFinite(val) ? val : null;
}

/**
 * Parses OCR bounding boxes from DAHAO MATE-A8 (or similar embroidery monitor) screenshots
 * into structured summary fields, design breakdown rows, and shift stitch records.
 */
export function parseDahaoOcrBoxes(boxes: OcrBox[]): {
  totalStitches: number | null;
  embTime: string;
  powerOnTime: string;
  stopTime: string;
  overallWorks: number | null;
  threadBreaks: number | null;
  designName: string;
  monitorModel: string;
  screenDateTime: string;
  meanTimeOfTB: string;
  estimateFinishTime: string;
  powerOnCounter: number | null;
  designs: MachineExtractedDesignRow[];
  stitchRecords: MachineExtractedStitchRecord[];
  rawText: string;
} {
  const cleanBoxes = boxes
    .map((b) => ({ ...b, text: String(b.text || '').trim() }))
    .filter((b) => b.text.length > 0);

  const rawText = cleanBoxes.map((b) => b.text).join('\n');

  // 1. Identify model & screen timestamp
  let monitorModel = '';
  let modelAnchorBox: OcrBox | undefined;
  for (const b of cleanBoxes) {
    const modelMatch = b.text.match(/(?:^|\s)(MATE[-\s]*[A-Z]*\d[A-Z0-9]*)\b/);
    if (modelMatch) {
      const normalized = modelMatch[1].toUpperCase().replace(/\s+/g, '-');
      monitorModel = rawText.toUpperCase().includes('DAHAO')
        ? `DAHAO ${normalized}`
        : normalized;
      modelAnchorBox = b;
      break;
    }
  }
  if (!monitorModel && rawText.toUpperCase().includes('DAHAO')) {
    monitorModel = 'DAHAO';
  }

  let screenDate = '';
  let screenTime = '';
  for (const b of cleanBoxes) {
    if (b.x > 0.65) {
      const d = b.text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
      if (d && !screenDate) screenDate = d[1];
      const t = b.text.match(/^(\d{2}:\d{2}:\d{2})$/);
      const nearTopHeader = modelAnchorBox ? Math.abs(b.y - modelAnchorBox.y) < 0.08 : b.y < 0.45;
      if (t && nearTopHeader && !screenTime) screenTime = t[1];
    }
  }
  const screenDateTime = [screenDate, screenTime].filter(Boolean).join(' ');

  // 2. Compute screen tilt slope dy/dx using known horizontal anchor pairs
  const slopes: number[] = [];
  const findBox = (pred: (norm: string, box: OcrBox) => boolean) =>
    cleanBoxes.find((b) => pred(normalizeLabel(b.text), b));

  const dahaoBox = findBox((n) => n.includes('dahao'));
  const mateBox = modelAnchorBox || findBox((n) => n.startsWith('mate'));
  if (dahaoBox && mateBox && Math.abs(mateBox.x - dahaoBox.x) > 0.2) {
    slopes.push((mateBox.y - dahaoBox.y) / (mateBox.x - dahaoBox.x));
  }

  const recTimeHdr = findBox((n) => n === 'recordtime');
  const recStitchHdr = findBox((n) => n.includes('recordstitch'));
  if (recTimeHdr && recStitchHdr && Math.abs(recStitchHdr.x - recTimeHdr.x) > 0.15) {
    slopes.push((recStitchHdr.y - recTimeHdr.y) / (recStitchHdr.x - recTimeHdr.x));
  }

  const designHdr = findBox((n) => n === 'design');
  const totalTimeHdr = findBox((n) => n === 'totaltime');
  if (designHdr && totalTimeHdr && Math.abs(totalTimeHdr.x - designHdr.x) > 0.15) {
    slopes.push((totalTimeHdr.y - designHdr.y) / (totalTimeHdr.x - designHdr.x));
  }

  const slope = slopes.length > 0 ? median(slopes) : 0;
  const deskewY = (b: OcrBox) => b.y - slope * b.x;

  // 3. Parse Screen Type A Summary Section (9 ordered DAHAO metrics)
  const SUMMARY_ROWS: Array<{
    key:
      | 'powerOnTime'
      | 'embTime'
      | 'stopTime'
      | 'powerOnCounter'
      | 'overallWorks'
      | 'threadBreaks'
      | 'meanTimeOfTB'
      | 'estimateFinishTime'
      | 'totalStitches';
    matchers: string[];
  }> = [
    { key: 'powerOnTime', matchers: ['powerontime'] },
    { key: 'embTime', matchers: ['embtime'] },
    { key: 'stopTime', matchers: ['stoptime'] },
    { key: 'powerOnCounter', matchers: ['poweroncounter'] },
    { key: 'overallWorks', matchers: ['overallworks', 'overaliworks'] },
    { key: 'threadBreaks', matchers: ['overalltb'] },
    { key: 'meanTimeOfTB', matchers: ['meantimeoftb', 'meartimeoftb'] },
    { key: 'estimateFinishTime', matchers: ['estimatefinishtime', 'esumatefinishtime'] },
    { key: 'totalStitches', matchers: ['totalsti', 'totaisti'] },
  ];

  const labelMatches = new Map<number, OcrBox>();
  for (const b of cleanBoxes) {
    if (b.x > 0.35) continue;
    const norm = normalizeLabel(b.text);
    for (let idx = 0; idx < SUMMARY_ROWS.length; idx++) {
      if (!labelMatches.has(idx) && SUMMARY_ROWS[idx].matchers.some((m) => norm.includes(m))) {
        labelMatches.set(idx, b);
        break;
      }
    }
  }

  let powerOnTime = '';
  let embTime = '';
  let stopTime = '';
  let powerOnCounter: number | null = null;
  let overallWorks: number | null = null;
  let threadBreaks: number | null = null;
  let meanTimeOfTB = '';
  let estimateFinishTime = '';
  let totalStitches: number | null = null;

  if (labelMatches.size >= 2) {
    const knownLabelIndices = Array.from(labelMatches.keys()).sort((a, b) => a - b);
    const firstLabelIdx = knownLabelIndices[0];
    const lastLabelIdx = knownLabelIndices[knownLabelIndices.length - 1];
    const firstLabel = labelMatches.get(firstLabelIdx)!;
    const lastLabel = labelMatches.get(lastLabelIdx)!;

    const labelSpan = Math.max(0.01, lastLabel.y - firstLabel.y);
    const estRowStep = labelSpan / Math.max(1, lastLabelIdx - firstLabelIdx);
    const estRow0LabelY = firstLabel.y - firstLabelIdx * estRowStep;
    const estRow8LabelY = estRow0LabelY + 8 * estRowStep;

    const minY = estRow0LabelY - estRowStep * 0.6;
    const maxY = estRow8LabelY + estRowStep * 2.5;

    // Candidate values lie in the middle value column (x between 0.27 and 0.68)
    const valueCandidates = cleanBoxes
      .filter(
        (b) =>
          b.x >= 0.27 &&
          b.x <= 0.68 &&
          b.y >= minY &&
          b.y <= maxY &&
          !normalizeLabel(b.text).startsWith('(') &&
          !['name', 'stitchnum', 'works', 'totaltime', 'designid'].includes(normalizeLabel(b.text))
      )
      .sort((a, b) => a.y - b.y);

    // Anchor value column top & bottom if available to handle perspective cleanly
    const topAnchorVal = valueCandidates.find((v) => /\d{1,2}:\d{2}:\d{2}/.test(v.text));
    const stiLabelBox = labelMatches.get(8);
    const bottomAnchorVal = stiLabelBox
      ? [...valueCandidates]
          .reverse()
          .find(
            (v) =>
              /^\d{3,}$/.test(v.text.replace(/,/g, '')) &&
              Math.abs(deskewY(v) - deskewY(stiLabelBox)) < estRowStep * 1.4
          )
      : undefined;

    const valRow0Y = topAnchorVal
      ? topAnchorVal.y
      : estRow0LabelY + slope * 0.24;
    const valRowStep =
      topAnchorVal && bottomAnchorVal && bottomAnchorVal.y > topAnchorVal.y
        ? (bottomAnchorVal.y - topAnchorVal.y) / 8
        : estRowStep;

    const TIME_ROW_INDICES = new Set([0, 1, 2, 6, 7]);
    const assignedRows = new Map<number, string>();
    for (const v of valueCandidates) {
      if (v.text.startsWith('(')) continue;
      // Only consider numeric or time-like values
      if (!/\d/.test(v.text)) continue;

      const isTimeLike = /\d{1,2}:\d{2}/.test(v.text);
      const isIntLike = /^\d+$/.test(v.text.replace(/,/g, ''));

      const approxIdx = Math.round((v.y - valRow0Y) / Math.max(0.008, valRowStep));
      if (approxIdx < 0 || approxIdx > 8) continue;

      // Enforce type compatibility: never assign HH:MM:SS to integer rows or plain ints to time rows
      if (TIME_ROW_INDICES.has(approxIdx) && !isTimeLike) continue;
      if (!TIME_ROW_INDICES.has(approxIdx) && !isIntLike) continue;

      const dist = Math.abs(v.y - (valRow0Y + approxIdx * valRowStep));
      if (dist <= valRowStep * 0.65 && !assignedRows.has(approxIdx)) {
        assignedRows.set(approxIdx, v.text);
      }
    }

    if (assignedRows.has(0)) powerOnTime = extractFirstTime(assignedRows.get(0)!);
    if (assignedRows.has(1)) embTime = extractFirstTime(assignedRows.get(1)!);
    if (assignedRows.has(2)) stopTime = extractFirstTime(assignedRows.get(2)!);
    if (assignedRows.has(3)) powerOnCounter = parseLeadingInt(assignedRows.get(3)!);
    if (assignedRows.has(4)) overallWorks = parseLeadingInt(assignedRows.get(4)!);
    if (assignedRows.has(5)) threadBreaks = parseLeadingInt(assignedRows.get(5)!);
    if (assignedRows.has(6)) meanTimeOfTB = extractFirstTime(assignedRows.get(6)!);
    if (assignedRows.has(7)) estimateFinishTime = extractFirstTime(assignedRows.get(7)!);
    if (assignedRows.has(8)) totalStitches = parseLeadingInt(assignedRows.get(8)!);
  }

  // 4. Parse Screen Type A Bottom Design Table
  const designs: MachineExtractedDesignRow[] = [];
  const nameHdr = findBox((n) => n === 'name');
  const stitchNumHdr = findBox((n) => n.includes('stitchnum'));
  const worksHdr = findBox((n) => n === 'works');
  const minTimeHdr = findBox((n) => n.includes('minmumtime') || n.includes('minimumtime'));
  const maxTimeHdr = findBox((n) => n.includes('maxmumtime') || n.includes('maximumtime'));

  const tableHeaders: Array<{ col: keyof MachineExtractedDesignRow; box: OcrBox }> = [];
  if (designHdr) tableHeaders.push({ col: 'design', box: designHdr });
  if (nameHdr) tableHeaders.push({ col: 'name', box: nameHdr });
  if (stitchNumHdr) tableHeaders.push({ col: 'stitchNum', box: stitchNumHdr });
  if (worksHdr) tableHeaders.push({ col: 'works', box: worksHdr });
  if (totalTimeHdr) tableHeaders.push({ col: 'totalTime', box: totalTimeHdr });
  if (minTimeHdr) tableHeaders.push({ col: 'minTime', box: minTimeHdr });
  if (maxTimeHdr) tableHeaders.push({ col: 'maxTime', box: maxTimeHdr });

  if (tableHeaders.length >= 2) {
    const sortedHdrs = [...tableHeaders].sort((a, b) => a.box.x - b.box.x);
    const leftHdr = sortedHdrs[0].box;
    const rightHdr = sortedHdrs[sortedHdrs.length - 1].box;
    const tableSlope =
      Math.abs(rightHdr.x - leftHdr.x) > 0.1
        ? (rightHdr.y - leftHdr.y) / (rightHdr.x - leftHdr.x)
        : slope;
    const tableDeskewY = (b: OcrBox) => b.y - tableSlope * b.x;

    const hdrDeskewY = median(tableHeaders.map((h) => tableDeskewY(h.box)));
    const tableCells = cleanBoxes
      .filter((b) => {
        const dy = tableDeskewY(b) - hdrDeskewY;
        // Rows right below table headers, above bottom toolbar
        if (dy <= 0.008 || dy > 0.22) return false;
        if (b.y > 0.78) return false;
        const norm = normalizeLabel(b.text);
        if (['index', 'designid', '3m'].includes(norm)) return false;
        if (/^([1-9]|10)$/.test(b.text) && b.x < (designHdr ? designHdr.x - 0.02 : 0.16)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => tableDeskewY(a) - tableDeskewY(b));

    const rowClusters: OcrBox[][] = [];
    for (const cell of tableCells) {
      const cy = tableDeskewY(cell);
      const lastCluster = rowClusters[rowClusters.length - 1];
      if (lastCluster && Math.abs(cy - tableDeskewY(lastCluster[0])) <= 0.01) {
        lastCluster.push(cell);
      } else {
        rowClusters.push([cell]);
      }
    }

    for (const cluster of rowClusters) {
      const row: MachineExtractedDesignRow = {};
      for (const cell of cluster) {
        let bestCol: keyof MachineExtractedDesignRow | null = null;
        let bestDist = Infinity;
        for (const h of tableHeaders) {
          const dist = Math.abs(cell.x - h.box.x);
          if (dist < bestDist) {
            bestDist = dist;
            bestCol = h.col;
          }
        }
        if (!bestCol || bestDist > 0.08) continue;

        if (bestCol === 'design') row.design = cell.text;
        else if (bestCol === 'name') row.name = cell.text;
        else if (bestCol === 'stitchNum') row.stitchNum = parseLeadingInt(cell.text);
        else if (bestCol === 'works') row.works = parseLeadingInt(cell.text);
        else if (bestCol === 'totalTime') row.totalTime = extractFirstTime(cell.text) || cell.text;
        else if (bestCol === 'minTime') row.minTime = extractFirstTime(cell.text) || cell.text;
        else if (bestCol === 'maxTime') row.maxTime = extractFirstTime(cell.text) || cell.text;
      }
      if (row.name || row.stitchNum != null || row.totalTime) {
        designs.push(row);
      }
    }
  }

  // Build concise designName string from extracted design rows
  const uniqueDesignNames = Array.from(
    new Set(designs.map((d) => d.name?.trim()).filter((v): v is string => Boolean(v)))
  );
  const designName = uniqueDesignNames.join(', ');

  // 5. Parse Screen Type B (Record Time & Record Stitchs)
  const stitchRecords: MachineExtractedStitchRecord[] = [];
  const timeRows = cleanBoxes
    .map((b) => ({ box: b, recordTime: extractDateTimeRecord(b.text) }))
    .filter((item) => Boolean(item.recordTime))
    .sort((a, b) => a.box.y - b.box.y);

  if (timeRows.length > 0) {
    const stitchCandidates = cleanBoxes.filter(
      (b) =>
        b.x > (recTimeHdr ? recTimeHdr.x + 0.15 : 0.42) &&
        /^\d+$/.test(b.text.replace(/,/g, '')) &&
        b.y >= timeRows[0].box.y - 0.025
    );

    const rowSpacing =
      timeRows.length >= 2
        ? (timeRows[timeRows.length - 1].box.y - timeRows[0].box.y) / (timeRows.length - 1)
        : 0.03;

    for (const tr of timeRows) {
      const targetY = deskewY(tr.box);
      let matchedVal = 0;
      let bestDist = Infinity;
      for (const sc of stitchCandidates) {
        const dist = Math.abs(deskewY(sc) - targetY);
        if (dist < bestDist && dist <= Math.max(0.016, rowSpacing * 0.55)) {
          bestDist = dist;
          matchedVal = Number(sc.text.replace(/,/g, ''));
        }
      }
      stitchRecords.push({
        recordTime: tr.recordTime,
        recordStitches: matchedVal,
      });
    }
  }

  return {
    totalStitches,
    embTime,
    powerOnTime,
    stopTime,
    overallWorks,
    threadBreaks,
    designName,
    monitorModel,
    screenDateTime,
    meanTimeOfTB,
    estimateFinishTime,
    powerOnCounter,
    designs,
    stitchRecords,
    rawText,
  };
}

async function runOcrOnImageFile(
  filePath: string
): Promise<{ boxes: OcrBox[]; engine: 'macos-vision' | 'tesseract' | 'none' }> {
  // Prefer precompiled macOS Vision OCR helper when running on macOS
  if (process.platform === 'darwin') {
    if (!fsSync.existsSync(VISION_OCR_BIN) && fsSync.existsSync(VISION_OCR_SRC)) {
      try {
        await execFileAsync('swiftc', ['-O', VISION_OCR_SRC, '-o', VISION_OCR_BIN], {
          timeout: 60000,
        });
      } catch {
        // Fallback below if swiftc unavailable
      }
    }

    if (fsSync.existsSync(VISION_OCR_BIN)) {
      const { stdout } = await execFileAsync(VISION_OCR_BIN, [filePath], {
        timeout: 15000,
        maxBuffer: 4 * 1024 * 1024,
      });
      const parsed = JSON.parse(stdout || '[]') as OcrBox[];
      return { boxes: Array.isArray(parsed) ? parsed : [], engine: 'macos-vision' };
    }
  }

  // Cross-platform fallback: tesseract CLI (if installed)
  try {
    const { stdout } = await execFileAsync(
      'tesseract',
      [filePath, 'stdout', '--psm', '6', 'tsv'],
      { timeout: 15000, maxBuffer: 4 * 1024 * 1024 }
    );
    const lines = stdout.split(/\r?\n/).slice(1);
    const boxes: OcrBox[] = [];
    for (const line of lines) {
      const cols = line.split('\t');
      if (cols.length < 12) continue;
      const text = (cols[11] || '').trim();
      if (!text) continue;
      const x = Number(cols[6]) || 0;
      const y = Number(cols[7]) || 0;
      const w = Number(cols[8]) || 0;
      const h = Number(cols[9]) || 0;
      boxes.push({
        text,
        x: x / 1600,
        y: y / 1200,
        w: w / 1600,
        h: h / 1200,
      });
    }
    return { boxes, engine: 'tesseract' };
  } catch {
    return { boxes: [], engine: 'none' };
  }
}

export interface OcrPhotoInput {
  dataUrl?: string;
  imageUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
}

async function resolvePhotoBuffer(
  photo: OcrPhotoInput
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  if (photo.dataUrl) {
    const base64Part = photo.dataUrl.includes(',')
      ? photo.dataUrl.split(',')[1]
      : photo.dataUrl;
    return {
      buffer: Buffer.from(base64Part, 'base64'),
      mimeType: photo.mimeType || 'image/jpeg',
    };
  }
  if (photo.imageUrl && /^https?:\/\//i.test(photo.imageUrl)) {
    const resp = await fetch(photo.imageUrl);
    if (!resp.ok) return null;
    const arrBuf = await resp.arrayBuffer();
    const contentType = resp.headers.get('content-type') || photo.mimeType || 'image/jpeg';
    return {
      buffer: Buffer.from(arrBuf),
      mimeType: contentType.split(';')[0].trim(),
    };
  }
  return null;
}

async function callGeminiVisionForDahao(
  photos: Array<{ buffer: Buffer; mimeType: string }>
): Promise<ExtractedPhotoBundle | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || photos.length === 0) return null;

  const parts: Array<Record<string, unknown>> = [
    {
      text: `Extract all DAHAO / embroidery machine monitor metrics from these photo(s) into strict JSON only with keys:
{
  "monitorModel": string,
  "screenDateTime": string,
  "powerOnTime": string,
  "embTime": string,
  "stopTime": string,
  "powerOnCounter": number | null,
  "overallWorks": number | null,
  "threadBreaks": number | null,
  "meanTimeOfTB": string,
  "estimateFinishTime": string,
  "totalStitches": number | null,
  "designName": string,
  "designs": [{"design": string, "name": string, "stitchNum": number | null, "works": number | null, "totalTime": string, "minTime": string, "maxTime": string}],
  "stitchRecords": [{"recordTime": string, "recordStitches": number}]
}`,
    },
  ];

  for (const p of photos) {
    parts.push({
      inline_data: {
        mime_type: p.mimeType || 'image/jpeg',
        data: p.buffer.toString('base64'),
      },
    });
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 },
      }),
    }
  );
  if (!res.ok) return null;
  const payload = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const jsonText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!jsonText) return null;
  const parsed = JSON.parse(jsonText) as Record<string, unknown>;

  return {
    totalStitches:
      typeof parsed.totalStitches === 'number' ? parsed.totalStitches : null,
    embTime: typeof parsed.embTime === 'string' ? parsed.embTime : '',
    powerOnTime: typeof parsed.powerOnTime === 'string' ? parsed.powerOnTime : '',
    stopTime: typeof parsed.stopTime === 'string' ? parsed.stopTime : '',
    overallWorks:
      typeof parsed.overallWorks === 'number' ? parsed.overallWorks : null,
    threadBreaks:
      typeof parsed.threadBreaks === 'number' ? parsed.threadBreaks : null,
    designName: typeof parsed.designName === 'string' ? parsed.designName : '',
    extractedData: {
      ocrEngine: 'gemini-vision',
      extractedAt: new Date().toISOString(),
      monitorModel:
        typeof parsed.monitorModel === 'string' ? parsed.monitorModel : '',
      screenDateTime:
        typeof parsed.screenDateTime === 'string' ? parsed.screenDateTime : '',
      meanTimeOfTB:
        typeof parsed.meanTimeOfTB === 'string' ? parsed.meanTimeOfTB : '',
      estimateFinishTime:
        typeof parsed.estimateFinishTime === 'string'
          ? parsed.estimateFinishTime
          : '',
      powerOnCounter:
        typeof parsed.powerOnCounter === 'number' ? parsed.powerOnCounter : null,
      designs: Array.isArray(parsed.designs)
        ? (parsed.designs as MachineExtractedDesignRow[])
        : [],
      stitchRecords: Array.isArray(parsed.stitchRecords)
        ? (parsed.stitchRecords as MachineExtractedStitchRecord[])
        : [],
    },
  };
}

/**
 * Extracts DAHAO machine monitor metrics from 1-4 uploaded photos (base64 dataUrl or Cloudinary HTTPS URL).
 * Uses Gemini Vision when GEMINI_API_KEY is configured, otherwise runs local Apple Vision (macOS)
 * or Tesseract OCR with perspective-aware layout parsing.
 */
export async function extractMonitorDataFromPhotos(
  photos: OcrPhotoInput[],
  dateKey?: string
): Promise<ExtractedPhotoBundle> {
  // Skip OCR on tiny dummy 1x1 test images (< 400 bytes) to keep unit tests instant
  const resolvedBuffers: Array<{ buffer: Buffer; mimeType: string }> = [];
  for (const p of photos) {
    if (p.dataUrl && (p.sizeBytes ?? p.dataUrl.length) <= 400) continue;
    try {
      const resolved = await resolvePhotoBuffer(p);
      if (resolved && resolved.buffer.length > 300) {
        resolvedBuffers.push(resolved);
      }
    } catch {
      // Ignore unreachable photo URL for OCR without failing the request
    }
  }

  if (resolvedBuffers.length === 0) {
    return {
      totalStitches: null,
      embTime: '',
      powerOnTime: '',
      stopTime: '',
      overallWorks: null,
      threadBreaks: null,
      designName: '',
      extractedData: {
        ocrEngine: 'none',
        extractedAt: new Date().toISOString(),
        designs: [],
        stitchRecords: [],
      },
    };
  }

  try {
    const geminiResult = await callGeminiVisionForDahao(resolvedBuffers);
    if (geminiResult) return geminiResult;
  } catch {
    // Fall through cleanly to local OCR
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gf-ocr-'));
  let engineUsed: string = 'none';
  const rawSections: string[] = [];

  let totalStitches: number | null = null;
  let embTime = '';
  let powerOnTime = '';
  let stopTime = '';
  let overallWorks: number | null = null;
  let threadBreaks: number | null = null;
  let designName = '';
  let monitorModel = '';
  let screenDateTime = '';
  let meanTimeOfTB = '';
  let estimateFinishTime = '';
  let powerOnCounter: number | null = null;
  const allDesigns: MachineExtractedDesignRow[] = [];
  const allStitchRecords: MachineExtractedStitchRecord[] = [];

  try {
    for (let idx = 0; idx < resolvedBuffers.length; idx++) {
      const p = resolvedBuffers[idx];
      const ext = p.mimeType.includes('png') ? 'png' : 'jpg';
      const imgPath = path.join(tmpDir, `photo_${idx}.${ext}`);
      await fs.writeFile(imgPath, p.buffer);

      const { boxes, engine } = await runOcrOnImageFile(imgPath);
      if (engine !== 'none') engineUsed = engine;
      if (boxes.length === 0) continue;

      const parsed = parseDahaoOcrBoxes(boxes);
      if (parsed.rawText) rawSections.push(`--- Photo ${idx + 1} ---\n${parsed.rawText}`);

      if (totalStitches == null && parsed.totalStitches != null) {
        totalStitches = parsed.totalStitches;
      }
      if (!embTime && parsed.embTime) embTime = parsed.embTime;
      if (!powerOnTime && parsed.powerOnTime) powerOnTime = parsed.powerOnTime;
      if (!stopTime && parsed.stopTime) stopTime = parsed.stopTime;
      if (overallWorks == null && parsed.overallWorks != null) {
        overallWorks = parsed.overallWorks;
      }
      if (threadBreaks == null && parsed.threadBreaks != null) {
        threadBreaks = parsed.threadBreaks;
      }
      if (!designName && parsed.designName) designName = parsed.designName;
      if (!monitorModel && parsed.monitorModel) monitorModel = parsed.monitorModel;
      if (!screenDateTime && parsed.screenDateTime) screenDateTime = parsed.screenDateTime;
      if (!meanTimeOfTB && parsed.meanTimeOfTB) meanTimeOfTB = parsed.meanTimeOfTB;
      if (!estimateFinishTime && parsed.estimateFinishTime) {
        estimateFinishTime = parsed.estimateFinishTime;
      }
      if (powerOnCounter == null && parsed.powerOnCounter != null) {
        powerOnCounter = parsed.powerOnCounter;
      }
      if (parsed.designs.length > 0) allDesigns.push(...parsed.designs);
      if (parsed.stitchRecords.length > 0) allStitchRecords.push(...parsed.stitchRecords);
    }
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }

  // If Photo 1 didn't have TotalSTI, derive totalStitches from matching date or latest stitch record
  if (totalStitches == null && allStitchRecords.length > 0) {
    if (dateKey) {
      const matchingDay = allStitchRecords.filter(
        (r) => r.recordTime.startsWith(dateKey) && r.recordStitches > 0
      );
      if (matchingDay.length > 0) {
        totalStitches = matchingDay.reduce((sum, r) => sum + r.recordStitches, 0);
      }
    }
    if (totalStitches == null) {
      const firstNonZero = allStitchRecords.find((r) => r.recordStitches > 0);
      if (firstNonZero) totalStitches = firstNonZero.recordStitches;
    }
  }

  // Fallback Works count from design table sum if summary row was illegible
  if (overallWorks == null && allDesigns.length > 0) {
    const worksSum = allDesigns.reduce((s, d) => s + (d.works || 0), 0);
    if (worksSum > 0) overallWorks = worksSum;
  }

  return {
    totalStitches,
    embTime,
    powerOnTime,
    stopTime,
    overallWorks,
    threadBreaks,
    designName,
    extractedData: {
      ocrEngine: engineUsed,
      extractedAt: new Date().toISOString(),
      monitorModel,
      screenDateTime,
      meanTimeOfTB,
      estimateFinishTime,
      powerOnCounter,
      designs: allDesigns,
      stitchRecords: allStitchRecords,
      rawText: rawSections.join('\n\n'),
    },
  };
}
