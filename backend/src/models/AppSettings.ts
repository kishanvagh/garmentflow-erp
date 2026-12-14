import mongoose, { Document, Schema } from 'mongoose';

export interface IAppSettings extends Document {
  key: string;
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  shiftStartTime: string;
  shiftEndTime: string;
  lateGraceMinutes: number;
  halfDayThresholdHours: number;
  fingerprintSyncEnabled: boolean;
  fingerprintDeviceNote: string;
  smartOfficeSyncKey?: string;
  lastSmartOfficeSyncAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const appSettingsSchema = new Schema<IAppSettings>(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
    },
    companyName: {
      type: String,
      default: 'Garment & Embroidery Works',
      trim: true,
    },
    companyAddress: {
      type: String,
      default: '',
      trim: true,
    },
    companyPhone: {
      type: String,
      default: '',
      trim: true,
    },
    shiftStartTime: {
      type: String,
      default: '09:00',
    },
    shiftEndTime: {
      type: String,
      default: '18:00',
    },
    lateGraceMinutes: {
      type: Number,
      default: 15,
      min: 0,
      max: 120,
    },
    halfDayThresholdHours: {
      type: Number,
      default: 5,
      min: 1,
      max: 12,
    },
    fingerprintSyncEnabled: {
      type: Boolean,
      default: false,
    },
    fingerprintDeviceNote: {
      type: String,
      default:
        'SmartOffice Suite 20.71 (MS Access) sync supported via Windows Sync Agent or CSV/XLSX import.',
    },
    smartOfficeSyncKey: {
      type: String,
      default: '',
    },
    lastSmartOfficeSyncAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'AppSettings',
  }
);

export const AppSettingsModel = mongoose.model<IAppSettings>('AppSettings', appSettingsSchema);
