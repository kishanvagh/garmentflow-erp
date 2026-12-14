import mongoose, { Document, Schema } from 'mongoose';

export interface IClothOrder extends Document {
  orderId: mongoose.Types.ObjectId;
  clothOrderDate: Date;
  supplierName: string;
  color: string;
  meters: number;
  clothReceivedDate?: Date | null;
  isReceived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const clothOrderSchema = new Schema<IClothOrder>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true,
    },
    clothOrderDate: {
      type: Date,
      required: true,
    },
    supplierName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    color: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    meters: {
      type: Number,
      required: true,
      min: 0.1,
    },
    clothReceivedDate: {
      type: Date,
      default: null,
    },
    isReceived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'ClothOrders',
  }
);

clothOrderSchema.index({ orderId: 1, isReceived: 1 });

export const ClothOrderModel = mongoose.model<IClothOrder>('ClothOrder', clothOrderSchema);
