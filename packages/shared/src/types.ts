export type UserRole = 'admin' | 'employee' | 'machine_worker';

export type OrderStatus = 'Not Started' | 'In Progress' | 'Completed';

export type ProductionStageName =
  | 'Waiting for Cloth'
  | 'Cloth Received'
  | 'On Machine'
  | 'Machine Work Completed'
  | 'Alter & Thread Cutting'
  | 'Sent to Stitching'
  | 'Received from Stitching'
  | 'Ready for Delivery'
  | 'Completed';

export type EmployeeDepartment =
  | 'Designer'
  | 'Machine Operator'
  | 'Stitching Staff'
  | 'Other Staff';

export type AccountStatus = 'Active' | 'Inactive';

export type AttendanceStatus = 'Present' | 'Absent' | 'Half Day' | 'Late';

export type AttendanceSource = 'Manual' | 'Fingerprint Import';

export interface AuthUser {
  id: string;
  username: string;
  role: UserRole;
  fullName: string;
  isActive: boolean;
  employeeRef?: string | null;
  employeeCode?: string | null;
  workerCode?: string | null;
}

export type MachineStatus = 'Active' | 'Maintenance' | 'Inactive';

export type MachineShift = 'Day' | 'Night' | 'Full Day';

export interface MachineWorkerDTO {
  _id: string;
  workerCode?: string;
  fullName: string;
  phone?: string;
  username: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  totalLogsCount?: number;
  recentMachines?: Array<{
    machineId: string;
    machineCode: string;
    machineName: string;
    lastLogDate: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface MachineDTO {
  _id: string;
  machineCode: string;
  machineName: string;
  machineModel?: string;
  heads?: number | null;
  location?: string;
  status: MachineStatus;
  notes?: string;
  totalLogsCount?: number;
  lastLogDate?: string | null;
  recentWorkers?: Array<{
    workerId: string;
    workerName: string;
    workerUsername: string;
    workerCode?: string;
    lastLogDate: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface MachineLogPhotoDTO {
  label?: string;
  mimeType: string;
  sizeBytes: number;
  publicId?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  thumbnailDataUrl?: string;
  dataUrl?: string;
  uploadedAt: string;
}

export interface MachineExtractedDesignRow {
  design?: string;
  name?: string;
  stitchNum?: number | null;
  works?: number | null;
  totalTime?: string;
  minTime?: string;
  maxTime?: string;
}

export interface MachineExtractedStitchRecord {
  recordTime: string;
  recordStitches: number;
}

export interface MachineExtractedDataDTO {
  ocrEngine?: string;
  extractedAt?: string | null;
  monitorModel?: string;
  screenDateTime?: string;
  meanTimeOfTB?: string;
  estimateFinishTime?: string;
  powerOnCounter?: number | null;
  designs?: MachineExtractedDesignRow[];
  stitchRecords?: MachineExtractedStitchRecord[];
  rawText?: string;
}

export interface MachineLogDTO {
  _id: string;
  machine: string | MachineDTO;
  machineCode: string;
  machineName: string;
  worker: string;
  workerName: string;
  workerUsername: string;
  workerCode?: string;
  logDate: string;
  dateKey: string;
  shift: MachineShift;
  photos: MachineLogPhotoDTO[];
  totalStitches?: number | null;
  embTime?: string;
  powerOnTime?: string;
  stopTime?: string;
  overallWorks?: number | null;
  threadBreaks?: number | null;
  designName?: string;
  notes?: string;
  adminNotes?: string;
  extractedData?: MachineExtractedDataDTO | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClothOrderDTO {
  _id: string;
  orderId: string;
  clothOrderDate: string;
  supplierName: string;
  color: string;
  meters: number;
  clothReceivedDate?: string | null;
  isReceived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderStagesDates {
  orderReceivedDate: string;
  clothReceivedDate?: string | null;
  machineStartDate?: string | null;
  machineCompletionDate?: string | null;
  alterCompletionDate?: string | null;
  sentToStitchingDate?: string | null;
  stitchingUnitName?: string;
  receivedFromStitchingDate?: string | null;
  readyForDeliveryDate?: string | null;
  finalDeliveryDate?: string | null;
}

export interface CustomerDTO {
  _id: string;
  name: string;
  phone: string;
  address: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderStageActorDTO {
  adminId: string;
  adminName: string;
  adminUsername: string;
  updatedAt: string;
}

export type OrderStageActorKey =
  | 'orderReceived'
  | 'clothOrdered'
  | 'clothReceived'
  | 'machineStart'
  | 'machineCompletion'
  | 'alterCompletion'
  | 'sentToStitching'
  | 'receivedFromStitching'
  | 'readyForDelivery'
  | 'finalDelivery';

export type OrderStageActorsMap = Partial<Record<OrderStageActorKey, OrderStageActorDTO>>;

export interface AdminUserDTO {
  _id: string;
  username: string;
  fullName: string;
  phone?: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDTO {
  _id: string;
  customerId: string | CustomerDTO;
  customerName: string;
  lotNumber: string;
  designNumber: string;
  itemName: string;
  totalPieces: number;
  notes?: string;
  orderReceivedDate: string;
  clothReceivedDate?: string | null;
  machineStartDate?: string | null;
  machineCompletionDate?: string | null;
  alterCompletionDate?: string | null;
  sentToStitchingDate?: string | null;
  stitchingUnitName?: string;
  receivedFromStitchingDate?: string | null;
  readyForDeliveryDate?: string | null;
  finalDeliveryDate?: string | null;
  stageActors?: OrderStageActorsMap;
  clothOrders?: ClothOrderDTO[];
  clothSummary?: {
    totalEntries: number;
    receivedEntries: number;
    totalMeters: number;
    allReceived: boolean;
  };
  currentStage: ProductionStageName;
  status: OrderStatus;
  progressPercentage: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeDTO {
  _id: string;
  employeeId: string;
  fullName: string;
  phone: string;
  username: string;
  department: EmployeeDepartment;
  joiningDate: string;
  status: AccountStatus;
  userId: string;
  biometricId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceDTO {
  _id: string;
  employee: string | EmployeeDTO;
  employeeCode: string;
  attendanceDate: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  status: AttendanceStatus;
  totalWorkingHours: number;
  source: AttendanceSource;
  notes?: string;
  uploadedBy?: string | { _id: string; username: string; fullName: string } | null;
  uploadBatchId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceUploadDTO {
  _id: string;
  fileName: string;
  source: 'CSV' | 'XLSX' | 'API';
  uploadedBy: string | { _id: string; username: string; fullName: string };
  totalRecords: number;
  importedCount: number;
  updatedCount?: number;
  skippedDuplicates: number;
  errorCount: number;
  rowErrors: string[];
  createdAt: string;
}

export interface AttendanceMonthlySummary {
  month: number;
  year: number;
  presentDays: number;
  absentDays: number;
  halfDays: number;
  lateDays: number;
  totalWorkingHours: number;
  totalMarkedDays: number;
}

export interface DashboardSummaryDTO {
  cards: {
    totalOrders: number;
    inProgressOrders: number;
    completedOrders: number;
    deliveredThisMonth: number;
    totalCustomers: number;
    totalEmployees: number;
  };
  stageCounts: Record<ProductionStageName, number>;
  recentOrders: OrderDTO[];
  delayedOrders: OrderDTO[];
  recentCustomers: CustomerDTO[];
  attendanceToday: {
    date: string;
    totalActiveEmployees: number;
    present: number;
    absent: number;
    halfDay: number;
    late: number;
    unmarked: number;
  };
}
