import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/config/db';
import { UserModel } from '../src/models/User';
import { parseDahaoOcrBoxes } from '../src/services/machinePhotoOcrService';
import * as cloudinaryService from '../src/services/cloudinaryService';

let mongoServer: MongoMemoryServer;
const app = createApp();

let adminToken = '';
let employeeToken = '';
let customerId = '';
let orderId = '';
let cloth1Id = '';
let cloth2Id = '';
let employeeDbId = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDatabase(mongoServer.getUri());

  const passwordHash = await bcrypt.hash('AdminSecret123', 10);
  await UserModel.create({
    username: 'admin',
    passwordHash,
    role: 'admin',
    fullName: 'Chief Admin',
    isActive: true,
  });
}, 30000);

afterAll(async () => {
  await disconnectDatabase();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Garment Order & Employee Management API', () => {
  it('checks health endpoint reports connected database', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.database.connected).toBe(true);
  });

  it('authenticates admin and blocks employee portal login for admin', async () => {
    const badPortal = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'AdminSecret123', portal: 'employee' });
    expect(badPortal.status).toBe(403);

    const ok = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'AdminSecret123', portal: 'admin' });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();
    expect(ok.body.user.role).toBe('admin');
    adminToken = ok.body.token;
  });

  it('creates customer, creates order, adds multiple cloths, enforces stage sequence & completes 9 stages', async () => {
    const custRes = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Mehta Textiles',
        phone: '9876543210',
        address: 'Surat Textile Market',
      });
    expect(custRes.status).toBe(201);
    customerId = custRes.body.customer._id;

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customerId,
        orderReceivedDate: '2026-11-01',
        lotNumber: 'LOT-101',
        designNumber: 'D-402',
        itemName: 'Embroidered Kurti',
        totalPieces: 500,
      });
    expect(orderRes.status).toBe(201);
    orderId = orderRes.body.order._id;
    expect(orderRes.body.order.currentStage).toBe('Waiting for Cloth');
    expect(orderRes.body.order.status).toBe('Not Started');

    // Cannot jump to Put on Machine before Cloth Received
    const invalidJump = await request(app)
      .patch(`/api/orders/${orderId}/stages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ machineStartDate: '2026-11-05' });
    expect(invalidJump.status).toBe(400);

    // Add 2 cloth orders
    const c1 = await request(app)
      .post(`/api/orders/${orderId}/cloth`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clothOrderDate: '2026-11-02',
        supplierName: 'Arvind Mills',
        color: 'Navy Blue',
        meters: 350,
      });
    expect(c1.status).toBe(201);
    cloth1Id = c1.body.order.clothOrders[0]._id;

    const c2 = await request(app)
      .post(`/api/orders/${orderId}/cloth`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clothOrderDate: '2026-11-02',
        supplierName: 'Raymond Fabrics',
        color: 'Ivory White',
        meters: 150,
      });
    expect(c2.status).toBe(201);
    cloth2Id = c2.body.order.clothOrders[1]._id;
    expect(c2.body.order.clothSummary.totalMeters).toBe(500);

    // Mark cloth 1 received -> still 1 of 2 received, Stage 3 cannot complete yet
    const r1 = await request(app)
      .patch(`/api/orders/${orderId}/cloth/${cloth1Id}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clothReceivedDate: '2026-11-04' });
    expect(r1.status).toBe(200);
    expect(r1.body.order.clothSummary.receivedEntries).toBe(1);
    expect(r1.body.order.clothSummary.allReceived).toBe(false);

    // Mark cloth 2 received -> auto-completes Stage 3
    const r2 = await request(app)
      .patch(`/api/orders/${orderId}/cloth/${cloth2Id}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clothReceivedDate: '2026-11-05' });
    expect(r2.status).toBe(200);
    expect(r2.body.order.clothSummary.allReceived).toBe(true);
    expect(r2.body.order.currentStage).toBe('Cloth Received');

    // Earlier date than previous stage must fail
    const badDate = await request(app)
      .patch(`/api/orders/${orderId}/stages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ machineStartDate: '2026-11-03' });
    expect(badDate.status).toBe(400);

    // Progress through stages 4..9 cleanly
    const s4to9 = await request(app)
      .patch(`/api/orders/${orderId}/stages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        machineStartDate: '2026-11-06',
        machineCompletionDate: '2026-11-08',
        alterCompletionDate: '2026-11-09',
        sentToStitchingDate: '2026-11-10',
        stitchingUnitName: 'Kiran Stitching Unit',
        receivedFromStitchingDate: '2026-11-12',
        readyForDeliveryDate: '2026-11-13',
        finalDeliveryDate: '2026-11-14',
      });
    expect(s4to9.status).toBe(200);
    expect(s4to9.body.order.currentStage).toBe('Completed');
    expect(s4to9.body.order.status).toBe('Completed');
    expect(s4to9.body.order.progressPercentage).toBe(100);
  });

  it('creates employee, enforces strict RBAC on employee login, and imports attendance without duplicates', async () => {
    const empRes = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'EMP-001',
        fullName: 'Ramesh Patel',
        phone: '9988776655',
        username: 'ramesh',
        password: 'EmployeePass123',
        department: 'Designer',
        joiningDate: '2026-01-15',
      });
    expect(empRes.status).toBe(201);
    employeeDbId = empRes.body.employee._id;

    // Create second employee to verify employee isolation
    await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'EMP-002',
        fullName: 'Suresh Shah',
        phone: '9988776600',
        username: 'suresh',
        password: 'EmployeePass123',
        department: 'Machine Operator',
        joiningDate: '2026-02-01',
      });

    // Manual attendance for EMP-001
    const attRes = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: employeeDbId,
        attendanceDate: '2026-11-10',
        checkInTime: '09:00',
        checkOutTime: '18:00',
      });
    expect(attRes.status).toBe(201);
    expect(attRes.body.record.status).toBe('Present');
    expect(attRes.body.record.totalWorkingHours).toBe(9);

    // Fingerprint CSV/API import with 1 duplicate and 1 new record
    const csvContent = [
      'employeeId,attendanceDate,checkInTime,checkOutTime',
      'EMP-001,2026-11-10,09:00,18:00',
      'EMP-001,2026-11-11,09:35,18:00',
      'EMP-002,2026-11-11,09:05,13:00',
    ].join('\n');

    const importRes = await request(app)
      .post('/api/attendance/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csvContent, 'utf8'), 'november_punches.csv');
    expect(importRes.status).toBe(201);
    expect(importRes.body.batch.importedCount).toBe(2);
    expect(importRes.body.batch.skippedDuplicates).toBe(1);

    // Log in as employee ramesh
    const empLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'ramesh', password: 'EmployeePass123', portal: 'employee' });
    expect(empLogin.status).toBe(200);
    employeeToken = empLogin.body.token;

    // Employee can view their own attendance ONLY
    const myAtt = await request(app)
      .get('/api/attendance/my?month=11&year=2026')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(myAtt.status).toBe(200);
    expect(myAtt.body.records).toHaveLength(2);
    expect(myAtt.body.summary.presentDays).toBe(1);
    expect(myAtt.body.summary.lateDays).toBe(1);

    // Employee MUST be blocked from all admin endpoints
    const forbiddenOrders = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(forbiddenOrders.status).toBe(403);

    const forbiddenDashboard = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(forbiddenDashboard.status).toBe(403);

    const forbiddenAllAttendance = await request(app)
      .get('/api/attendance?month=11&year=2026')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(forbiddenAllAttendance.status).toBe(403);

    const forbiddenAddAttendance = await request(app)
      .post('/api/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        employeeId: employeeDbId,
        attendanceDate: '2026-11-12',
        status: 'Present',
      });
    expect(forbiddenAddAttendance.status).toBe(403);
  });

  it('returns accurate dashboard summary and reports for admin', async () => {
    const dash = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.cards.totalOrders).toBe(1);
    expect(dash.body.cards.completedOrders).toBe(1);
    expect(dash.body.cards.totalCustomers).toBe(1);
    expect(dash.body.cards.totalEmployees).toBe(2);

    const rep = await request(app)
      .get('/api/reports/orders')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rep.status).toBe(200);
    expect(rep.body.orders).toHaveLength(1);
    expect(rep.body.customerSummary[0].customerName).toBe('Mehta Textiles');
  });

  it('syncs raw SmartOffice punches with x-sync-key and merges same-day check-out', async () => {
    const statusRes = await request(app)
      .get('/api/attendance/smartoffice-status')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statusRes.status).toBe(200);
    const syncKey = statusRes.body.syncKey as string;
    expect(syncKey.length).toBeGreaterThanOrEqual(32);

    // Invalid sync key rejected
    const badSync = await request(app)
      .post('/api/attendance/smartoffice-sync')
      .set('x-sync-key', 'wrong-key')
      .send({
        punches: [{ employeeId: 'EMP-001', punchDateTime: '2026-12-05T09:00:00' }],
      });
    expect(badSync.status).toBe(401);

    // Morning punch-in
    const morningRes = await request(app)
      .post('/api/attendance/smartoffice-sync')
      .set('x-sync-key', syncKey)
      .send({
        deviceName: 'SmartOffice Suite 20.71 (MS Access)',
        punches: [{ employeeId: 'EMP-001', punchDateTime: '2026-12-05T09:00:00' }],
      });
    expect(morningRes.status).toBe(201);
    expect(morningRes.body.batch.importedCount).toBe(1);

    // Evening punch-out updates same-day record
    const eveningRes = await request(app)
      .post('/api/attendance/smartoffice-sync')
      .set('x-sync-key', syncKey)
      .send({
        deviceName: 'SmartOffice Suite 20.71 (MS Access)',
        punches: [
          { employeeId: 'EMP-001', punchDateTime: '2026-12-05T09:00:00' },
          { employeeId: 'EMP-001', punchDateTime: '2026-12-05T18:00:00' },
        ],
      });
    expect(eveningRes.status).toBe(201);
    expect(eveningRes.body.batch.updatedCount).toBe(1);

    // Re-sending unchanged punches skips duplicate
    const repeatRes = await request(app)
      .post('/api/attendance/smartoffice-sync')
      .set('x-sync-key', syncKey)
      .send({
        punches: [
          { employeeId: 'EMP-001', punchDateTime: '2026-12-05T09:00:00' },
          { employeeId: 'EMP-001', punchDateTime: '2026-12-05T18:00:00' },
        ],
      });
    expect(repeatRes.status).toBe(201);
    expect(repeatRes.body.batch.skippedDuplicates).toBe(1);

    // Verify employee sees merged 9 hours in their December attendance
    const empDec = await request(app)
      .get('/api/attendance/my?month=12&year=2026')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(empDec.status).toBe(200);
    expect(empDec.body.records).toHaveLength(1);
    expect(empDec.body.records[0].checkInTime).toBe('09:00');
    expect(empDec.body.records[0].checkOutTime).toBe('18:00');
    expect(empDec.body.records[0].totalWorkingHours).toBe(9);

    // Sync processed SmartOffice record with T-Duration (e.g. 08:15 after break deduction,
    // NOT OutTime - InTime which would be 9h)
    const tDurRes = await request(app)
      .post('/api/attendance/smartoffice-sync')
      .set('x-sync-key', syncKey)
      .send({
        deviceName: 'SmartOffice Suite 20.71 (MS Access)',
        records: [
          {
            employeeId: 'EMP-001',
            attendanceDate: '2026-12-06',
            checkInTime: '09:00',
            checkOutTime: '18:00',
            tDuration: '08:15',
            status: 'Present',
          },
        ],
      });
    expect(tDurRes.status).toBe(201);
    expect(tDurRes.body.batch.importedCount).toBe(1);

    // Updating T-Duration in minutes (510 = 8.5h) updates existing record
    const tDurMinUpdate = await request(app)
      .post('/api/attendance/smartoffice-sync')
      .set('x-sync-key', syncKey)
      .send({
        records: [
          {
            employeeId: 'EMP-001',
            attendanceDate: '2026-12-06',
            checkInTime: '09:00',
            checkOutTime: '18:00',
            tDuration: 510,
            status: 'Present',
          },
        ],
      });
    expect(tDurMinUpdate.status).toBe(201);
    expect(tDurMinUpdate.body.batch.updatedCount).toBe(1);

    const empDecAfter = await request(app)
      .get('/api/attendance/my?month=12&year=2026')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(empDecAfter.status).toBe(200);
    const dec6 = empDecAfter.body.records.find((r: { dateKey: string }) => r.dateKey === '2026-12-06');
    expect(dec6.totalWorkingHours).toBe(8.5);
  });

  it('manages machines, separate machine worker accounts, monitor photo uploads, and admin visibility', async () => {
    // Admin creates an embroidery machine
    const machineRes = await request(app)
      .post('/api/machines')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        machineCode: 'M-01',
        machineName: 'Jiwa Embroidery 01',
        machineModel: 'DAHAO MATE-A8',
        heads: 12,
        location: 'Hall A',
        status: 'Active',
      });
    expect(machineRes.status).toBe(201);
    const machineId = machineRes.body.machine._id;

    // Admin creates a separate machine worker account (not an attendance employee)
    const workerRes = await request(app)
      .post('/api/machines/workers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Suresh Operator',
        workerCode: 'MW-01',
        phone: '9988776655',
        username: 'suresh_mw',
        password: 'WorkerPass123',
        isActive: true,
      });
    expect(workerRes.status).toBe(201);
    const workerId = workerRes.body.worker._id;

    // Portal isolation: machine worker cannot log in via admin/employee portal
    const blockedPortal = await request(app)
      .post('/api/auth/login')
      .send({ username: 'suresh_mw', password: 'WorkerPass123', portal: 'employee' });
    expect(blockedPortal.status).toBe(403);

    // Admin cannot log into machine_worker portal
    const adminBlocked = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'AdminSecret123', portal: 'machine_worker' });
    expect(adminBlocked.status).toBe(403);

    // Machine Worker logs into machine_worker portal
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ username: 'suresh_mw', password: 'WorkerPass123', portal: 'machine_worker' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('machine_worker');
    expect(loginRes.body.user.employeeRef).toBeNull();
    const mwToken = loginRes.body.token;

    // Strict RBAC: machine worker cannot access admin routes or employee attendance
    const forbiddenOrders = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${mwToken}`);
    expect(forbiddenOrders.status).toBe(403);

    const forbiddenAttendance = await request(app)
      .get('/api/attendance/my?month=12&year=2026')
      .set('Authorization', `Bearer ${mwToken}`);
    expect(forbiddenAttendance.status).toBe(403);

    const forbiddenAdminMachines = await request(app)
      .get('/api/machines/logs')
      .set('Authorization', `Bearer ${mwToken}`);
    expect(forbiddenAdminMachines.status).toBe(403);

    // Machine worker fetches available machines
    const mwMachines = await request(app)
      .get('/api/machines/worker/machines')
      .set('Authorization', `Bearer ${mwToken}`);
    expect(mwMachines.status).toBe(200);
    expect(mwMachines.body.machines).toHaveLength(1);

    // Without Cloudinary configured, photo upload returns 503 and does not write base64 into MongoDB
    const sampleDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const statusSpy = vi
      .spyOn(cloudinaryService, 'getCloudinaryStatus')
      .mockReturnValueOnce({ configured: false, cloudName: '', folder: 'garmentflow/test' })
      .mockReturnValue({ configured: true, cloudName: 'test-cloud', folder: 'garmentflow/test' });

    const noCloudRes = await request(app)
      .post('/api/machines/worker/logs')
      .set('Authorization', `Bearer ${mwToken}`)
      .send({
        machineId,
        logDate: '2026-12-12',
        shift: 'Day',
        photos: [
          {
            label: 'Machine Stats Screen',
            mimeType: 'image/png',
            sizeBytes: 120,
            dataUrl: sampleDataUrl,
            thumbnailDataUrl: sampleDataUrl,
          },
        ],
      });
    expect(noCloudRes.status).toBe(503);

    // Mock Cloudinary upload & delete so photos store Cloudinary URLs instead of MongoDB base64
    const uploadSpy = vi
      .spyOn(cloudinaryService, 'uploadMonitorPhotoToCloudinary')
      .mockResolvedValue({
        publicId: 'garmentflow/test/M-01/sample123',
        imageUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/sample123.jpg',
        thumbnailUrl: 'https://res.cloudinary.com/test-cloud/image/upload/w_400/sample123.jpg',
        sizeBytes: 120,
        mimeType: 'image/jpeg',
      });
    const deleteSpy = vi.spyOn(cloudinaryService, 'deleteCloudinaryPhotos').mockResolvedValue();

    // Machine worker submits daily monitor photo + DAHAO readings
    const uploadRes = await request(app)
      .post('/api/machines/worker/logs')
      .set('Authorization', `Bearer ${mwToken}`)
      .send({
        machineId,
        logDate: '2026-12-12',
        shift: 'Day',
        photos: [
          {
            label: 'Machine Stats Screen',
            mimeType: 'image/png',
            sizeBytes: 120,
            dataUrl: sampleDataUrl,
            thumbnailDataUrl: sampleDataUrl,
          },
        ],
        totalStitches: 134699,
        embTime: '03:14:13',
        overallWorks: 5,
        threadBreaks: 142,
        designName: '1059- PLAZ',
      });
    expect(uploadRes.status).toBe(201);
    expect(uploadSpy).toHaveBeenCalledTimes(1);
    const logId = uploadRes.body.log._id;

    // Worker views own uploads
    const myLogsRes = await request(app)
      .get('/api/machines/worker/my-logs')
      .set('Authorization', `Bearer ${mwToken}`);
    expect(myLogsRes.status).toBe(200);
    expect(myLogsRes.body.logs).toHaveLength(1);

    // Admin sees machine logs, associated worker on the machine, and Cloudinary URLs (no base64 in MongoDB)
    const adminLogs = await request(app)
      .get(`/api/machines/logs?machineId=${machineId}&workerId=${workerId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminLogs.status).toBe(200);
    expect(adminLogs.body.logs).toHaveLength(1);
    expect(adminLogs.body.logs[0].workerName).toBe('Suresh Operator');

    const adminMachines = await request(app)
      .get('/api/machines')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminMachines.status).toBe(200);
    expect(adminMachines.body.machines[0].recentWorkers[0].workerName).toBe('Suresh Operator');

    const fullDetail = await request(app)
      .get(`/api/machines/logs/${logId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(fullDetail.status).toBe(200);
    expect(fullDetail.body.log.photos[0].imageUrl).toBe(
      'https://res.cloudinary.com/test-cloud/image/upload/v1/sample123.jpg'
    );
    expect(fullDetail.body.log.photos[0].publicId).toBe('garmentflow/test/M-01/sample123');
    expect(fullDetail.body.log.photos[0].dataUrl).toBeUndefined();

    const patchRes = await request(app)
      .patch(`/api/machines/logs/${logId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ totalStitches: 208079, adminNotes: 'Verified against DAHAO monitor' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.log.totalStitches).toBe(208079);

    const extractRes = await request(app)
      .post(`/api/machines/logs/${logId}/extract`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(extractRes.status).toBe(200);
    expect(extractRes.body.log).toBeTruthy();

    const delRes = await request(app)
      .delete(`/api/machines/logs/${logId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(deleteSpy).toHaveBeenCalledWith(['garmentflow/test/M-01/sample123']);

    statusSpy.mockRestore();
    uploadSpy.mockRestore();
    deleteSpy.mockRestore();
  });

  it('extracts summary metrics, design table rows, and stitch records from DAHAO MATE-A8 OCR boxes', () => {
    const summaryScreen = parseDahaoOcrBoxes([
      { text: 'AE DAHAO', x: 0.13, y: 0.356, w: 0.09, h: 0.02 },
      { text: 'MATE-A8', x: 0.7, y: 0.389, w: 0.1, h: 0.02 },
      { text: '16:01:31', x: 0.851, y: 0.392, w: 0.06, h: 0.015 },
      { text: '2026-12-12', x: 0.838, y: 0.409, w: 0.07, h: 0.015 },
      { text: 'Power On Time', x: 0.135, y: 0.388, w: 0.08, h: 0.014 },
      { text: 'Emb Time', x: 0.134, y: 0.406, w: 0.056, h: 0.014 },
      { text: 'Stop Time', x: 0.135, y: 0.427, w: 0.055, h: 0.011 },
      { text: 'Power On Counter', x: 0.131, y: 0.444, w: 0.102, h: 0.017 },
      { text: 'Overali Works', x: 0.131, y: 0.461, w: 0.078, h: 0.017 },
      { text: 'Overall T.B.', x: 0.13, y: 0.479, w: 0.065, h: 0.017 },
      { text: 'Mear. Time of T.B.', x: 0.128, y: 0.496, w: 0.08, h: 0.016 },
      { text: 'Esümate Finish Time', x: 0.128, y: 0.516, w: 0.09, h: 0.016 },
      { text: 'TotaISTI:', x: 0.126, y: 0.534, w: 0.05, h: 0.016 },
      { text: '19:00:43', x: 0.381, y: 0.405, w: 0.06, h: 0.015 },
      { text: '03:14:13', x: 0.379, y: 0.425, w: 0.06, h: 0.015 },
      { text: '15:46:30', x: 0.376, y: 0.445, w: 0.06, h: 0.015 },
      { text: '142', x: 0.386, y: 0.506, w: 0.03, h: 0.015 },
      { text: '00:05:5014:0380.', x: 0.337, y: 0.518, w: 0.08, h: 0.015 },
      { text: '00:00:00', x: 0.369, y: 0.542, w: 0.06, h: 0.015 },
      { text: '134699', x: 0.37, y: 0.56, w: 0.05, h: 0.015 },
      { text: 'Design', x: 0.186, y: 0.564, w: 0.04, h: 0.014 },
      { text: 'Name', x: 0.324, y: 0.582, w: 0.04, h: 0.014 },
      { text: 'StitchNum', x: 0.382, y: 0.588, w: 0.06, h: 0.014 },
      { text: 'Total Time', x: 0.547, y: 0.607, w: 0.06, h: 0.014 },
      { text: '33', x: 0.186, y: 0.581, w: 0.02, h: 0.014 },
      { text: '1059- PLAZ', x: 0.307, y: 0.596, w: 0.06, h: 0.014 },
      { text: '27610', x: 0.389, y: 0.606, w: 0.04, h: 0.014 },
      { text: '05:12:57', x: 0.547, y: 0.627, w: 0.06, h: 0.014 },
    ]);

    expect(summaryScreen.monitorModel).toBe('DAHAO MATE-A8');
    expect(summaryScreen.screenDateTime).toBe('2026-12-12 16:01:31');
    expect(summaryScreen.powerOnTime).toBe('19:00:43');
    expect(summaryScreen.embTime).toBe('03:14:13');
    expect(summaryScreen.stopTime).toBe('15:46:30');
    expect(summaryScreen.threadBreaks).toBe(142);
    expect(summaryScreen.meanTimeOfTB).toBe('00:05:50');
    expect(summaryScreen.estimateFinishTime).toBe('00:00:00');
    expect(summaryScreen.totalStitches).toBe(134699);
    expect(summaryScreen.designName).toBe('1059- PLAZ');
    expect(summaryScreen.designs).toHaveLength(1);
    expect(summaryScreen.designs[0].stitchNum).toBe(27610);

    const recordScreen = parseDahaoOcrBoxes([
      { text: 'DAHAO', x: 0.128, y: 0.201, w: 0.06, h: 0.02 },
      { text: 'MATE-A8', x: 0.66, y: 0.207, w: 0.08, h: 0.02 },
      { text: 'Record Time', x: 0.263, y: 0.26, w: 0.1, h: 0.02 },
      { text: 'Record Stitchs', x: 0.548, y: 0.267, w: 0.12, h: 0.02 },
      { text: '2026-12-11 21:00:48', x: 0.25, y: 0.292, w: 0.15, h: 0.018 },
      { text: '208079', x: 0.583, y: 0.302, w: 0.07, h: 0.018 },
      { text: '2026-12-10 21:00:59', x: 0.251, y: 0.321, w: 0.15, h: 0.018 },
      { text: '232801', x: 0.583, y: 0.333, w: 0.07, h: 0.018 },
      { text: '2026-12-10 09:04:03', x: 0.251, y: 0.351, w: 0.15, h: 0.018 },
    ]);

    expect(recordScreen.stitchRecords).toEqual([
      { recordTime: '2026-12-11 21:00:48', recordStitches: 208079 },
      { recordTime: '2026-12-10 21:00:59', recordStitches: 232801 },
      { recordTime: '2026-12-10 09:04:03', recordStitches: 0 },
    ]);
  });

  it('supports multiple admins, name/password updates, and tracks which admin completed each order stage', async () => {
    // Employee must be denied access to /api/admins
    const forbiddenRes = await request(app)
      .get('/api/admins')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(forbiddenRes.status).toBe(403);

    // Create 2nd admin
    const createRes = await request(app)
      .post('/api/admins')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Kishan Supervisor',
        username: 'kishan.admin',
        password: 'InitialPass123',
        phone: '9988776655',
      });
    expect(createRes.status).toBe(201);
    const secondAdminId = createRes.body.admin._id as string;

    // List admins shows both seeded admin and new admin
    const listRes = await request(app)
      .get('/api/admins')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.admins.length).toBeGreaterThanOrEqual(2);
    const firstAdmin = listRes.body.admins.find((a: { username: string }) => a.username === 'admin');
    expect(firstAdmin).toBeTruthy();

    // Cannot deactivate own currently logged-in account
    const selfDeactivate = await request(app)
      .put(`/api/admins/${firstAdmin._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(selfDeactivate.status).toBe(400);

    // Update 2nd admin name & password
    const renameRes = await request(app)
      .put(`/api/admins/${secondAdminId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'Kishanbhai Master' });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.admin.fullName).toBe('Kishanbhai Master');

    const pwRes = await request(app)
      .patch(`/api/admins/${secondAdminId}/password`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ newPassword: 'UpdatedPass456' });
    expect(pwRes.status).toBe(200);

    // Login as 2nd admin using updated password
    const secondLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'kishan.admin', password: 'UpdatedPass456', portal: 'admin' });
    expect(secondLogin.status).toBe(200);
    const secondAdminToken = secondLogin.body.token as string;
    expect(secondLogin.body.user.fullName).toBe('Kishanbhai Master');

    // Admin 1 creates an order (Stage 1) and adds/receives cloth (Stages 2 & 3)
    const orderCreate = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        newCustomer: { name: 'Patel Creation', phone: '9123456789' },
        orderReceivedDate: '2026-12-01',
        lotNumber: 'LOT-MULTI-01',
        designNumber: 'D-901',
        itemName: 'Embroidery Saree',
        totalPieces: 50,
      });
    expect(orderCreate.status).toBe(201);
    const orderId = orderCreate.body.order._id as string;
    expect(orderCreate.body.order.stageActors.orderReceived.adminUsername).toBe('admin');

    const clothAdd = await request(app)
      .post(`/api/orders/${orderId}/cloth`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clothOrderDate: '2026-12-02',
        supplierName: 'Vikas Mills',
        color: 'Maroon',
        meters: 100,
      });
    expect(clothAdd.status).toBe(201);
    expect(clothAdd.body.order.stageActors.clothOrdered.adminUsername).toBe('admin');
    const clothId = clothAdd.body.order.clothOrders[0]._id as string;

    const clothReceive = await request(app)
      .patch(`/api/orders/${orderId}/cloth/${clothId}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clothReceivedDate: '2026-12-03' });
    expect(clothReceive.status).toBe(200);
    expect(clothReceive.body.order.stageActors.clothReceived.adminUsername).toBe('admin');

    // Admin 2 completes Stage 4 (Put on Machine)
    const stage4Res = await request(app)
      .patch(`/api/orders/${orderId}/stages`)
      .set('Authorization', `Bearer ${secondAdminToken}`)
      .send({ machineStartDate: '2026-12-04' });
    expect(stage4Res.status).toBe(200);
    expect(stage4Res.body.order.stageActors.orderReceived.adminUsername).toBe('admin');
    expect(stage4Res.body.order.stageActors.clothReceived.adminUsername).toBe('admin');
    expect(stage4Res.body.order.stageActors.machineStart.adminUsername).toBe('kishan.admin');
    expect(stage4Res.body.order.stageActors.machineStart.adminName).toBe('Kishanbhai Master');

    // Admin 2 updates their own display name via /api/auth/profile -> order attribution syncs
    const selfProfileRes = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${secondAdminToken}`)
      .send({ fullName: 'Kishan Vagh' });
    expect(selfProfileRes.status).toBe(200);
    expect(selfProfileRes.body.user.fullName).toBe('Kishan Vagh');

    const refreshedOrder = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(refreshedOrder.status).toBe(200);
    expect(refreshedOrder.body.order.stageActors.machineStart.adminName).toBe('Kishan Vagh');

    // Clearing Stage 4 removes its actor attribution cleanly while keeping earlier stages
    const clearStage4 = await request(app)
      .patch(`/api/orders/${orderId}/stages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ machineStartDate: null, cascadeClear: true });
    expect(clearStage4.status).toBe(200);
    expect(clearStage4.body.order.stageActors.machineStart).toBeUndefined();
    expect(clearStage4.body.order.stageActors.clothReceived.adminUsername).toBe('admin');
  });
});
