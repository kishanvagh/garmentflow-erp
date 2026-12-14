import mongoose, { Document, Schema } from 'mongoose';
import { AttendanceSource, AttendanceStatus } from '@garment/shared';

export interface IAttendance extends Document {
  employee: mongoose.Types.ObjectId;
  employeeCode: string;
  attendanceDate: Date;
  dateKey: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  status: AttendanceStatus;
  totalWorkingHours: number;
  source: AttendanceSource;
  notes?: string;
  uploadedBy?: mongoose.Types.ObjectId | null;
  uploadBatchId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSchema = new Schema<IAttendance>(
  {
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    employeeCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    attendanceDate: {
      type: Date,
      required: true,
      index: true,
    },
    dateKey: {
      type: String,
      required: true,
      trim: true,
    },
    checkInTime: {
      type: String,
      default: null,
      trim: true,
    },
    checkOutTime: {
      type: String,
      default: null,
      trim: true,
    },
    status: {
      type: String,
      enum: ['Present', 'Absent', 'Half Day', 'Late'],
      required: true,
      index: true,
    },
    totalWorkingHours: {
      type: Number,
      default: 0,
      min: 0,
      max: 24,
    },
    source: {
      type: String,
      enum: ['Manual', 'Fingerprint Import'],
      default: 'Manual',
      index: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    uploadBatchId: {
      type: Schema.Types.ObjectId,
      ref: 'AttendanceUpload',
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'Attendance',
  }
);

// Prevent duplicate attendance records for the same employee on the same calendar date
attendanceSchema.index({ employee: 1, dateKey: 1 }, { unique: true });
attendanceSchema.index({ dateKey: 1, status: 1 });

export const AttendanceModel = mongoose.model<IAttendance>('Attendance', attendanceSchema);
