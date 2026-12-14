# SmartOffice Suite 20.71 (MS Access) Sync Agent

This lightweight Windows PowerShell agent runs on the Windows PC where **SmartOffice Suite 20.71** stores its Microsoft Access (`.mdb` / `.accdb`) database. It requires **no Node.js or extra database software**—it uses built-in Windows PowerShell + Microsoft Access OLEDB drivers.

## How It Works
1. Copies your SmartOffice `.mdb` / `.accdb` file to `%TEMP%` before reading, so **SmartOffice Desktop is never locked or interrupted**.
2. Reads employee codes and punch logs from the last 7 days (`lookbackDays`).
3. Pushes punches securely via HTTPS/HTTP to GarmentFlow's `POST /api/attendance/smartoffice-sync` endpoint using your persistent `x-sync-key`.
4. GarmentFlow automatically:
   - Groups earliest punch as **Check-In** and latest punch as **Check-Out**.
   - Updates same-day **Check-Out** when employees punch out in the evening.
   - Calculates total working hours and status (`Present`, `Late`, `Half Day`, `Absent`) from your Settings.
   - Prevents duplicates and never overwrites manual Admin edits.

---

## Setup Steps (on the SmartOffice Windows PC)

1. Copy this folder (`integrations/smartoffice-access-sync`) to `C:\GarmentFlowSync\`.
2. Copy `config.example.json` to `config.json` and update:
   - `mdbPath`: Full path to your SmartOffice `.mdb` file (check **SmartOffice → Database Settings** to verify exact path, e.g. `C:\\Program Files (x86)\\SmartOffice\\eTimeTrackLite1.mdb`).
   - `apiUrl`: Your GarmentFlow backend API URL (e.g. `https://your-api.com/api` or `http://192.168.1.50:5001/api`).
   - `syncKey`: Copy the **SmartOffice Sync Key** from **GarmentFlow → Admin Panel → Attendance → SmartOffice Sync** (or **Settings**).
3. Make sure each employee in **GarmentFlow → Employees** has either:
   - `Employee ID` matching SmartOffice's `EmployeeCode`, **OR**
   - `Fingerprint Machine ID` (`biometricId`) matching SmartOffice's device user ID.
4. Double-click **`test-connection.bat`** to verify it detects your Access tables and sample punches.
5. Double-click **`run-sync.bat`** to perform your first sync.
6. Right-click **`install-task.bat`** → **Run as administrator** to automatically sync **once daily at 10:00 AM (`10:00`)** in the background.
