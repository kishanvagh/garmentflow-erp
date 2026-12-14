import mongoose, { Document, Schema } from 'mongoose';
import { MachineStatus } from '@garment/shared';

export interface IMachine extends Document {
  machineCode: string;
  machineName: string;
  machineModel?: string;
  heads?: number | null;
  location?: string;
  status: MachineStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const machineSchema = new Schema<IMachine>(
  {
    machineCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    machineName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    machineModel: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    heads: {
      type: Number,
      min: 1,
      max: 200,
      default: null,
    },
    location: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    status: {
      type: String,
      enum: ['Active', 'Maintenance', 'Inactive'],
      default: 'Active',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  {
    timestamps: true,
    collection: 'Machines',
  }
);

machineSchema.index({ machineName: 1 });
machineSchema.index({ status: 1, machineCode: 1 });

export const MachineModel = mongoose.model<IMachine>('Machine', machineSchema);
