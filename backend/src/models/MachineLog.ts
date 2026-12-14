import mongoose, { Document, Schema } from 'mongoose';
import { MachineShift } from '@garment/shared';

export interface IMachineLogPhoto {
  label?: string;
  mimeType: string;
  sizeBytes: number;
  publicId: string;
  imageUrl: string;
  thumbnailUrl: string;
  uploadedAt: Date;
}

export interface IMachineLog extends Document {
  machine: mongoose.Types.ObjectId;
  machineCode: string;
  machineName: string;
  worker: mongoose.Types.ObjectId;
  workerName: string;
  workerUsername: string;
  workerCode?: string;
  logDate: Date;
  dateKey: string;
  shift: MachineShift;
  photos: IMachineLogPhoto[];
  totalStitches?: number | null;
  embTime?: string;
  powerOnTime?: string;
  stopTime?: string;
  overallWorks?: number | null;
  threadBreaks?: number | null;
  designName?: string;
  notes?: string;
  adminNotes?: string;
  extractedData?: {
    ocrEngine?: string;
    extractedAt?: string | null;
    monitorModel?: string;
    screenDateTime?: string;
    meanTimeOfTB?: string;
    estimateFinishTime?: string;
    powerOnCounter?: number | null;
    designs?: Array<{
      design?: string;
      name?: string;
      stitchNum?: number | null;
      works?: number | null;
      totalTime?: string;
      minTime?: string;
      maxTime?: string;
    }>;
    stitchRecords?: Array<{
      recordTime: string;
      recordStitches: number;
    }>;
    rawText?: string;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

const machineLogPhotoSchema = new Schema<IMachineLogPhoto>(
  {
    label: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    mimeType: {
      type: String,
      required: true,
      maxlength: 80,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    publicId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    imageUrl: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    thumbnailUrl: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    uploadedAt: {
      type: Date,
      default: () => new Date(),
    },
  },
  { _id: false }
);

const machineLogSchema = new Schema<IMachineLog>(
  {
    machine: {
      type: Schema.Types.ObjectId,
      ref: 'Machine',
      required: true,
      index: true,
    },
    machineCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    machineName: {
      type: String,
      required: true,
      trim: true,
    },
    worker: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workerName: {
      type: String,
      required: true,
      trim: true,
    },
    workerUsername: {
      type: String,
      required: true,
      trim: true,
    },
    workerCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    logDate: {
      type: Date,
      required: true,
      index: true,
    },
    dateKey: {
      type: String,
      required: true,
      index: true,
    },
    shift: {
      type: String,
      enum: ['Day', 'Night', 'Full Day'],
      default: 'Day',
      index: true,
    },
    photos: {
      type: [machineLogPhotoSchema],
      validate: {
        validator: (arr: IMachineLogPhoto[]) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 4,
        message: 'At least 1 monitor photo (maximum 4) is required.',
      },
      required: true,
    },
    totalStitches: {
      type: Number,
      min: 0,
      default: null,
    },
    embTime: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',
    },
    powerOnTime: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',
    },
    stopTime: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',
    },
    overallWorks: {
      type: Number,
      min: 0,
      default: null,
    },
    threadBreaks: {
      type: Number,
      min: 0,
      default: null,
    },
    designName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 600,
      default: '',
    },
    adminNotes: {
      type: String,
      trim: true,
      maxlength: 600,
      default: '',
    },
    extractedData: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'MachineLogs',
  }
);

machineLogSchema.index({ dateKey: -1, createdAt: -1 });
machineLogSchema.index({ machine: 1, dateKey: -1 });
machineLogSchema.index({ worker: 1, dateKey: -1 });

export const MachineLogModel = mongoose.model<IMachineLog>('MachineLog', machineLogSchema);
