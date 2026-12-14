import mongoose, { Document, Schema } from 'mongoose';

export interface IAttendanceUpload extends Document {
  fileName: string;
  source: 'CSV' | 'XLSX' | 'API';
  uploadedBy: mongoose.Types.ObjectId;
  totalRecords: number;
  importedCount: number;
  updatedCount: number;
  skippedDuplicates: number;
  errorCount: number;
  rowErrors: string[];
  createdAt: Date;
  updatedAt: Date;
}

const attendanceUploadSchema = new Schema<IAttendanceUpload>(
  {
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    source: {
      type: String,
      enum: ['CSV', 'XLSX', 'API'],
      required: true,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    totalRecords: {
      type: Number,
      required: true,
      min: 0,
    },
    importedCount: {
      type: Number,
      required: true,
      min: 0,
    },
    updatedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    skippedDuplicates: {
      type: Number,
      required: true,
      min: 0,
    },
    errorCount: {
      type: Number,
      required: true,
      min: 0,
    },
    rowErrors: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'AttendanceUploads',
  }
);

attendanceUploadSchema.index({ createdAt: -1 });

export const AttendanceUploadModel = mongoose.model<IAttendanceUpload>(
  'AttendanceUpload',
  attendanceUploadSchema
);
