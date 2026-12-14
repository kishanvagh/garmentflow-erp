# GarmentFlow — Garment Order & Employee Management Software

A cross-platform **Garment & Embroidery Manufacturing Management Application** supporting **Windows Desktop**, **macOS Desktop**, **Android Mobile**, and **iOS Mobile** from a single shared TypeScript architecture backed by **MongoDB Atlas**.

---

## 1. Key Capabilities

### Two Completely Separate Panels
1. **Admin Panel** (role: `admin`)
   - **Dashboard**: Summary cards (Total Orders, In Progress, Completed, Delivered This Month, Total Customers, Total Employees), Orders across all 9 Production Stages, Recent Orders, Delayed Orders (7+ days without update), Recently Added Customers, and Today's Employee Attendance Summary.
   - **Order Management (9-Stage Workflow)**:
     1. Order Received from Customer (inline add new customer or select existing)
     2. Cloth Ordered (multiple cloth entries per order, total meters, supplier, color)
     3. Cloth Received (auto-tracks `X of Y cloths received`, Mark as Received)
     4. Put on Machine
     5. Machine Work Done
     6. Alter & Thread Cutting
     7. Sent to Stitching Unit (optional stitching unit name)
     8. Received from Stitching Unit (+ optional Ready for Delivery date)
     9. Delivered to Customer (automatically marks order `Completed` at 100%)
     - Strict stage sequence & chronological date validation (backend + frontend), color-coded progress bar (Red 0–30%, Orange 31–70%, Blue 71–99%, Green 100%), horizontal desktop stepper & vertical mobile stepper.
   - **Customer Management**: Add/edit/search customers, view Total/In-Progress/Completed orders and Total Pieces with tabs.
   - **Employee Management**: Add/edit employees & designers, assign Employee IDs, create login credentials, reset passwords, activate/deactivate accounts, optional biometric device ID mapping.
   - **Attendance Management**: Monthly calendar & list view, manual add/edit/delete, CSV/XLSX fingerprint machine file import with duplicate prevention & upload audit history, Excel/PDF export.
   - **Reports & Analytics**: Total, Completed, Pending, Stage-wise, Customer-wise, Lot-wise, Monthly Production, and Employee Attendance reports with **Excel (.xlsx)** and **PDF (.pdf)** export.
   - **Application Settings**: Company details, shift start/end & grace rules, admin password change, JSON cloud backup, and activity logs.

2. **Designer / Employee Panel** (role: `employee`)
   - Simplified, mobile-friendly, strictly read-only personal attendance portal.
   - Displays Employee Name, Employee ID, Department, Month selector, Monthly Summary (Present, Absent, Half Day, Late, Total Working Hours), Calendar View, and History List.
   - Backend RBAC (`requireAdmin` / `requireEmployee`) strictly prevents employees from accessing orders, customers, other employees' attendance, or admin settings.

---

## 2. Project Folder Structure

```text
garment_software/
├── package.json                  # Monorepo workspaces & unified scripts
├── .env.example                  # Root env reference
├── docs/
│   └── ARCHITECTURE.md           # Modular architecture & Phase 2 extension guide
├── packages/
│   └── shared/                   # Shared types, 9-stage calculations & validators
├── backend/                      # Node.js + Express + TypeScript + MongoDB Atlas
│   ├── src/
│   │   ├── config/               # Env & MongoDB Atlas connection manager
│   │   ├── models/               # Users, Customers, Orders, ClothOrders, Employees, Attendance, AttendanceUploads, ActivityLogs, AppSettings
│   │   ├── middleware/           # JWT auth, RBAC guards, Zod validation, error handler
│   │   ├── services/             # Order workflow, attendance import service, activity logger
│   │   ├── routes/               # REST API routes
│   │   └── scripts/              # Initial Admin seed CLI
│   └── tests/                    # Automated API & MongoDB integration tests
├── frontend/                     # Shared React + TypeScript + Tailwind + Capacitor UI
│   ├── capacitor.config.ts       # Android & iOS native app configuration
│   ├── public/                   # App icon & installable PWA manifest
│   └── src/
│       ├── components/           # Layouts (desktop sidebar + mobile bottom nav), steppers, modals
│       ├── context/              # AuthContext
│       ├── pages/                # Admin & Employee panels
│       └── services/             # API client & Excel/PDF exporters
└── desktop/                      # Electron wrapper for Windows & macOS
    ├── src/                      # Electron main & preload processes
    └── assets/                   # Desktop application icon
```

---

## 3. MongoDB Atlas Cloud Database Setup

1. Create a free or dedicated cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. In **Database Access**, create a database user with `readWrite` permissions.
3. In **Network Access**, allow your server IP (or `0.0.0.0/0` if deploying backend on a cloud host with dynamic IPs).
4. Copy your SRV connection string (`mongodb+srv://...`).
5. Create `backend/.env` from `backend/.env.example`:
   ```bash
   cp backend/.env.example backend/.env
   ```
   Fill in `MONGODB_URI`, a strong `JWT_SECRET` (at least 32 characters), and `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD`.

6. **Collections Created Automatically with Indexes**:
   - `Users` (`username` unique, `role + isActive`)
   - `Customers` (`name`, `phone`, `createdAt`)
   - `Orders` (`customerId`, `lotNumber`, `designNumber`, `customerName`, `status + currentStage`, `updatedAt`)
   - `ClothOrders` (`orderId + isReceived`)
   - `Employees` (`employeeId` unique, `username` unique, `userId` unique, `biometricId` sparse)
   - `Attendance` (unique compound index on `{ employee, dateKey }` preventing duplicate daily records)
   - `AttendanceUploads` (`createdAt`, `uploadedBy`)
   - `ActivityLogs` (`createdAt`, `actorId`, `entityType`)
   - `AppSettings` (`key` unique)

---

## 4. Installation & Running Locally

### Prerequisites
- Node.js `>= 20` and npm `>= 10`

### Install Dependencies & Build Shared Package
```bash
npm install
npm run build:shared
```

### Seed Initial Administrator Account
```bash
npm run seed:admin
```

### Run Backend & Frontend in Development
```bash
# Terminal 1 — Backend API (http://localhost:5001)
npm run dev:backend

# Terminal 2 — Frontend UI (http://localhost:5173)
npm run dev:frontend
```

### Run Automated Tests (Backend Integration + Frontend Logic)
```bash
npm test
```

---

## 5. Building Installable Software for All 4 Platforms

> **Note on Cloud Sync**: Point `frontend/.env` (`VITE_API_URL=https://your-deployed-api.com/api`) to your hosted Node.js + MongoDB Atlas backend before building Desktop/Mobile installers, or set it directly from the Login / Settings screen inside the app.

### A. Windows Desktop (`.exe` Installer & Portable)
```bash
npm run build:frontend
npm --workspace=desktop run build:win
```
Output installers are generated in `desktop/release/`.

### B. macOS Desktop (`.dmg` & `.zip`)
```bash
npm run build:frontend
npm --workspace=desktop run build:mac
```
Output `.dmg` is generated in `desktop/release/`.
To preview the Electron desktop app locally during development:
```bash
npm run build:frontend
npm --workspace=desktop run dev
```

### C. Android Mobile (`.apk` / `.aab` via Capacitor)
Requires Android Studio & JDK 17+.
```bash
cd frontend
npm run build
npx cap add android        # Run once on first setup
npx cap sync android
npx cap open android       # Opens Android Studio -> Build > Generate Signed Bundle / APK
```

### D. iOS Mobile (`.ipa` via Capacitor)
Requires macOS with Xcode & CocoaPods.
```bash
cd frontend
npm run build
npx cap add ios            # Run once on first setup
npx cap sync ios
npx cap open ios           # Opens Xcode -> Product > Archive to distribute
```
