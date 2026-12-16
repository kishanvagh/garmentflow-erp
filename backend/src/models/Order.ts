import mongoose, { Document, Schema } from 'mongoose';
import {
  OrderStageActorKey,
  OrderStatus,
  ProductionStageName,
  PRODUCTION_STAGES_ORDER,
} from '@garment/shared';

export interface IOrderStageActor {
  adminId: mongoose.Types.ObjectId;
  adminName: string;
  adminUsername: string;
  updatedAt: Date;
}

export type IOrderStageActors = Partial<Record<OrderStageActorKey, IOrderStageActor>>;

export interface IOrder extends Document {
  customerId: mongoose.Types.ObjectId;
  customerName: string;
  lotNumber: string;
  designNumber: string;
  itemName: string;
  totalPieces: number;
  notes?: string;
  orderReceivedDate: Date;
  clothReceivedDate?: Date | null;
  machineStartDate?: Date | null;
  machineCompletionDate?: Date | null;
  alterCompletionDate?: Date | null;
  sentToStitchingDate?: Date | null;
  stitchingUnitName?: string;
  receivedFromStitchingDate?: Date | null;
  readyForDeliveryDate?: Date | null;
  finalDeliveryDate?: Date | null;
  stageActors?: IOrderStageActors;
  currentStage: ProductionStageName;
  status: OrderStatus;
  progressPercentage: number;
  createdAt: Date;
  updatedAt: Date;
}

const stageActorSchema = new Schema<IOrderStageActor>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    adminName: { type: String, required: true, trim: true },
    adminUsername: { type: String, required: true, trim: true },
    updatedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const stageActorsSubSchema = new Schema<IOrderStageActors>(
  {
    orderReceived: { type: stageActorSchema, default: undefined },
    clothOrdered: { type: stageActorSchema, default: undefined },
    clothReceived: { type: stageActorSchema, default: undefined },
    machineStart: { type: stageActorSchema, default: undefined },
    machineCompletion: { type: stageActorSchema, default: undefined },
    alterCompletion: { type: stageActorSchema, default: undefined },
    sentToStitching: { type: stageActorSchema, default: undefined },
    receivedFromStitching: { type: stageActorSchema, default: undefined },
    readyForDelivery: { type: stageActorSchema, default: undefined },
    finalDelivery: { type: stageActorSchema, default: undefined },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
    },
    lotNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    designNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    totalPieces: {
      type: Number,
      required: true,
      min: 1,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    orderReceivedDate: {
      type: Date,
      required: true,
    },
    clothReceivedDate: { type: Date, default: null },
    machineStartDate: { type: Date, default: null },
    machineCompletionDate: { type: Date, default: null },
    alterCompletionDate: { type: Date, default: null },
    sentToStitchingDate: { type: Date, default: null },
    stitchingUnitName: { type: String, default: '', trim: true, maxlength: 150 },
    receivedFromStitchingDate: { type: Date, default: null },
    readyForDeliveryDate: { type: Date, default: null },
    finalDeliveryDate: { type: Date, default: null },
    stageActors: { type: stageActorsSubSchema, default: () => ({}) },
    currentStage: {
      type: String,
      enum: PRODUCTION_STAGES_ORDER,
      default: 'Waiting for Cloth',
      index: true,
    },
    status: {
      type: String,
      enum: ['Not Started', 'In Progress', 'Completed'],
      default: 'Not Started',
      index: true,
    },
    progressPercentage: {
      type: Number,
      default: 11,
      min: 0,
      max: 100,
    },
  },
  {
    timestamps: true,
    collection: 'Orders',
  }
);

orderSchema.index({ lotNumber: 1 });
orderSchema.index({ designNumber: 1 });
orderSchema.index({ customerName: 1 });
orderSchema.index({ status: 1, currentStage: 1 });
orderSchema.index({ updatedAt: -1 });
orderSchema.index({ finalDeliveryDate: -1 });

export const OrderModel = mongoose.model<IOrder>('Order', orderSchema);
