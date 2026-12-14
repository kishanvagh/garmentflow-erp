import mongoose, { Document, Schema } from 'mongoose';
import { AccountStatus, EmployeeDepartment } from '@garment/shared';

export interface IEmployee extends Document {
  employeeId: string;
  fullName: string;
  phone: string;
  username: string;
  department: EmployeeDepartment;
  joiningDate: Date;
  status: AccountStatus;
  userId: mongoose.Types.ObjectId;
  biometricId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const employeeSchema = new Schema<IEmployee>(
  {
    employeeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 60,
    },
    department: {
      type: String,
      enum: ['Designer', 'Machine Operator', 'Stitching Staff', 'Other Staff'],
      required: true,
      index: true,
    },
    joiningDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive'],
      default: 'Active',
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    biometricId: {
      type: String,
      trim: true,
      sparse: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'Employees',
  }
);

employeeSchema.index({ fullName: 1 });
employeeSchema.index({ status: 1, department: 1 });

export const EmployeeModel = mongoose.model<IEmployee>('Employee', employeeSchema);
