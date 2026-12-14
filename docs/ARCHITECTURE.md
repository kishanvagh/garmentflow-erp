# Modular Architecture & Future Phase Extensions

## 1. Shared Business Logic (`@garment/shared`)
All domain types, 9-stage production workflow rules, progress percentage thresholds, and chronological date validations live in `packages/shared/src/stages.ts`. Both the Express API (`backend/src/services/orderWorkflowService.ts`) and React UI (`frontend/src/components/orders/OrderStepper.tsx`) consume this single source of truth.

## 2. Role-Based Access Control (RBAC)
- Authentication issues signed JWT tokens (`backend/src/routes/auth.ts`).
- Every protected request executes `authenticate` (`backend/src/middleware/auth.ts`), which verifies the token signature AND queries MongoDB `Users` to ensure `isActive === true`.
- Admin endpoints enforce `requireAdmin`.
- Employee attendance self-service (`GET /api/attendance/my`) enforces `requireEmployee` and restricts queries to `employee: req.user.employeeRef`.

## 3. Phase 2 Fingerprint Machine Integration Guide
The attendance subsystem is decoupled behind `backend/src/services/attendanceImportService.ts`:
- **Phase 1 (Current)**: Admin uploads `.csv` or `.xlsx` exports via `POST /api/attendance/import`.
- **Phase 2 (Hardware Sync)**:
  - Each `Employee` already stores an optional `biometricId`.
  - Devices (ZKTeco, eSSL, or cloud biometric push webhooks) can post normalized punch arrays directly to `POST /api/attendance/import-api` (or via a scheduled sync worker invoking `importAttendanceRecords(...)`).
  - `importAttendanceRecords` automatically:
    1. Matches employees by `employeeId` or `biometricId`.
    2. Computes working hours and assigns `Present` / `Late` / `Half Day` / `Absent` using `AppSettings` (`shiftStartTime`, `lateGraceMinutes`, `halfDayThresholdHours`).
    3. Prevents duplicate records via `{ employee, dateKey }` unique index checks.
    4. Writes an audit record in `AttendanceUploads` recording `uploadedBy`, `importedCount`, `skippedDuplicates`, and row errors.

## 4. Planned Future Modules
The modular route/service/model layout makes adding new modules straightforward without altering existing collections:
- **Salary & Payroll**: Add `PayrollRuns` collection referencing `Employee` and querying monthly `Attendance` summaries.
- **Production Cost & Inventory**: Add `CostSheets` and `InventoryItems` referencing `Order` and `ClothOrder`.
- **WhatsApp / Customer Notifications**: Hook into `orderWorkflowService.ts` stage transitions and `ActivityLogs` via an asynchronous notification queue.
