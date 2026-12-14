import mongoose, { Document, Schema } from 'mongoose';
import { UserRole } from '@garment/shared';

export interface IUser extends Document {
  username: string;
  passwordHash: string;
  role: UserRole;
  fullName: string;
  isActive: boolean;
  employeeRef?: mongoose.Types.ObjectId | null;
  workerCode?: string;
  phone?: string;
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 60,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['admin', 'employee', 'machine_worker'],
      required: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    employeeRef: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    workerCode: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 40,
      sparse: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'Users',
  }
);

userSchema.index({ role: 1, isActive: 1 });

export const UserModel = mongoose.model<IUser>('User', userSchema);
