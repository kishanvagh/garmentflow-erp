import mongoose from 'mongoose';
import {
  computeOrderMetrics,
  OrderStageActorKey,
  OrderStageActorsMap,
  OrderStagesDates,
  toDateOnlyKey,
  validateStageSequenceAndDates,
} from '@garment/shared';
import { AuthenticatedUser } from '../middleware/auth';
import { ClothOrderModel, IClothOrder } from '../models/ClothOrder';
import { IOrder, IOrderStageActor, IOrderStageActors, OrderModel } from '../models/Order';
import { AppError } from '../middleware/errorHandler';

const CASCADE_STAGE_ORDER: Array<keyof OrderStagesDates> = [
  'orderReceivedDate',
  'clothReceivedDate',
  'machineStartDate',
  'machineCompletionDate',
  'alterCompletionDate',
  'sentToStitchingDate',
  'receivedFromStitchingDate',
  'readyForDeliveryDate',
  'finalDeliveryDate',
];

const STAGE_DATE_FIELD_TO_ACTOR_KEY: Array<{
  field: keyof OrderStagesDates;
  actorKey: OrderStageActorKey;
}> = [
  { field: 'orderReceivedDate', actorKey: 'orderReceived' },
  { field: 'clothReceivedDate', actorKey: 'clothReceived' },
  { field: 'machineStartDate', actorKey: 'machineStart' },
  { field: 'machineCompletionDate', actorKey: 'machineCompletion' },
  { field: 'alterCompletionDate', actorKey: 'alterCompletion' },
  { field: 'sentToStitchingDate', actorKey: 'sentToStitching' },
  { field: 'receivedFromStitchingDate', actorKey: 'receivedFromStitching' },
  { field: 'readyForDeliveryDate', actorKey: 'readyForDelivery' },
  { field: 'finalDeliveryDate', actorKey: 'finalDelivery' },
];

export function buildStageActor(actor: AuthenticatedUser): IOrderStageActor {
  return {
    adminId: new mongoose.Types.ObjectId(actor.id),
    adminName: actor.fullName || actor.username,
    adminUsername: actor.username,
    updatedAt: new Date(),
  };
}

const ALL_ACTOR_KEYS: OrderStageActorKey[] = [
  'orderReceived',
  'clothOrdered',
  'clothReceived',
  'machineStart',
  'machineCompletion',
  'alterCompletion',
  'sentToStitching',
  'receivedFromStitching',
  'readyForDelivery',
  'finalDelivery',
];

export function cloneStageActors(order: IOrder): IOrderStageActors {
  const result: IOrderStageActors = {};
  const src = order.stageActors;
  if (!src) return result;
  for (const key of ALL_ACTOR_KEYS) {
    const entry = src[key];
    if (entry && entry.adminId) {
      result[key] = {
        adminId: entry.adminId,
        adminName: entry.adminName,
        adminUsername: entry.adminUsername,
        updatedAt: entry.updatedAt,
      };
    }
  }
  return result;
}

export async function syncAdminDetailsAcrossOrders(
  adminId: string,
  adminName: string,
  adminUsername: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(adminId)) return;
  const oid = new mongoose.Types.ObjectId(adminId);
  await Promise.all(
    ALL_ACTOR_KEYS.map((key) =>
      OrderModel.updateMany(
        { [`stageActors.${key}.adminId`]: oid },
        {
          $set: {
            [`stageActors.${key}.adminName`]: adminName,
            [`stageActors.${key}.adminUsername`]: adminUsername,
          },
        }
      )
    )
  );
}

function serializeStageActors(raw?: IOrderStageActors | null): OrderStageActorsMap {
  const result: OrderStageActorsMap = {};
  if (!raw) return result;
  for (const key of ALL_ACTOR_KEYS) {
    const entry = raw[key];
    if (entry && entry.adminId) {
      result[key] = {
        adminId: entry.adminId.toString(),
        adminName: entry.adminName,
        adminUsername: entry.adminUsername,
        updatedAt:
          entry.updatedAt instanceof Date
            ? entry.updatedAt.toISOString()
            : String(entry.updatedAt),
      };
    }
  }
  return result;
}

export function extractOrderDates(order: IOrder): OrderStagesDates {
  return {
    orderReceivedDate: order.orderReceivedDate.toISOString(),
    clothReceivedDate: order.clothReceivedDate ? order.clothReceivedDate.toISOString() : null,
    machineStartDate: order.machineStartDate ? order.machineStartDate.toISOString() : null,
    machineCompletionDate: order.machineCompletionDate
      ? order.machineCompletionDate.toISOString()
      : null,
    alterCompletionDate: order.alterCompletionDate ? order.alterCompletionDate.toISOString() : null,
    sentToStitchingDate: order.sentToStitchingDate ? order.sentToStitchingDate.toISOString() : null,
    stitchingUnitName: order.stitchingUnitName || '',
    receivedFromStitchingDate: order.receivedFromStitchingDate
      ? order.receivedFromStitchingDate.toISOString()
      : null,
    readyForDeliveryDate: order.readyForDeliveryDate
      ? order.readyForDeliveryDate.toISOString()
      : null,
    finalDeliveryDate: order.finalDeliveryDate ? order.finalDeliveryDate.toISOString() : null,
  };
}

export async function recalculateAndSaveOrder(order: IOrder): Promise<{
  order: IOrder;
  clothOrders: IClothOrder[];
}> {
  const clothOrders = await ClothOrderModel.find({ orderId: order._id }).sort({
    clothOrderDate: 1,
    createdAt: 1,
  });

  const clothDtos = clothOrders.map((c) => ({
    isReceived: c.isReceived,
    meters: c.meters,
    clothReceivedDate: c.clothReceivedDate ? c.clothReceivedDate.toISOString() : null,
  }));

  const dates = extractOrderDates(order);
  const metrics = computeOrderMetrics(dates, clothDtos);

  order.currentStage = metrics.currentStage;
  order.status = metrics.status;
  order.progressPercentage = metrics.progressPercentage;

  await order.save();
  return { order, clothOrders };
}

export function formatOrderResponse(order: IOrder, clothOrders: IClothOrder[]) {
  const totalMeters = clothOrders.reduce((sum, c) => sum + c.meters, 0);
  const receivedEntries = clothOrders.filter((c) => c.isReceived || Boolean(c.clothReceivedDate)).length;
  const plainOrder = order.toObject();
  return {
    ...plainOrder,
    stageActors: serializeStageActors(order.stageActors),
    clothOrders: clothOrders.map((c) => c.toObject()),
    clothSummary: {
      totalEntries: clothOrders.length,
      receivedEntries,
      totalMeters: Math.round(totalMeters * 100) / 100,
      allReceived: clothOrders.length > 0 && receivedEntries === clothOrders.length,
    },
  };
}

export async function updateOrderStages(params: {
  orderId: string;
  updates: Partial<OrderStagesDates>;
  cascadeClear?: boolean;
  actor?: AuthenticatedUser;
}) {
  const order = await OrderModel.findById(params.orderId);
  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }

  const clothOrders = await ClothOrderModel.find({ orderId: order._id });
  const totalCloth = clothOrders.length;
  const allClothReceived =
    totalCloth > 0 && clothOrders.every((c) => c.isReceived || Boolean(c.clothReceivedDate));

  const currentDates = extractOrderDates(order);
  const mergedDates: OrderStagesDates = {
    ...currentDates,
    ...params.updates,
  };

  // If clearing a stage and cascadeClear is confirmed, clear downstream stages too
  if (params.cascadeClear) {
    let cleared = false;
    for (const field of CASCADE_STAGE_ORDER) {
      if (field === 'orderReceivedDate') continue;
      if (field in params.updates && !params.updates[field]) {
        cleared = true;
      }
      if (cleared) {
        (mergedDates as unknown as Record<string, string | null | undefined>)[field] = null;
      }
    }
  }

  const validation = validateStageSequenceAndDates(mergedDates, totalCloth, allClothReceived);
  if (!validation.valid) {
    throw new AppError(validation.error || 'Invalid stage sequence.', 400, 'STAGE_VALIDATION_FAILED');
  }

  const parseDate = (val?: string | null): Date | null => {
    if (!val) return null;
    const key = toDateOnlyKey(val);
    if (!key) return null;
    return new Date(`${key}T00:00:00.000Z`);
  };

  if (mergedDates.orderReceivedDate) {
    order.orderReceivedDate = parseDate(mergedDates.orderReceivedDate) || order.orderReceivedDate;
  }
  order.clothReceivedDate = parseDate(mergedDates.clothReceivedDate);
  order.machineStartDate = parseDate(mergedDates.machineStartDate);
  order.machineCompletionDate = parseDate(mergedDates.machineCompletionDate);
  order.alterCompletionDate = parseDate(mergedDates.alterCompletionDate);
  order.sentToStitchingDate = parseDate(mergedDates.sentToStitchingDate);
  if (typeof mergedDates.stitchingUnitName === 'string') {
    order.stitchingUnitName = mergedDates.stitchingUnitName.trim();
  }
  order.receivedFromStitchingDate = parseDate(mergedDates.receivedFromStitchingDate);
  order.readyForDeliveryDate = parseDate(mergedDates.readyForDeliveryDate);
  order.finalDeliveryDate = parseDate(mergedDates.finalDeliveryDate);

  // Track which admin completed or updated each production stage, and clear attribution if cleared
  const nextActors: IOrderStageActors = cloneStageActors(order);
  for (const { field, actorKey } of STAGE_DATE_FIELD_TO_ACTOR_KEY) {
    const prevKey = toDateOnlyKey(currentDates[field]);
    const nextKey = toDateOnlyKey(mergedDates[field]);

    if (!nextKey) {
      nextActors[actorKey] = undefined;
      continue;
    }

    if (params.actor && (field in params.updates || !nextActors[actorKey])) {
      if (prevKey !== nextKey || !nextActors[actorKey]) {
        nextActors[actorKey] = buildStageActor(params.actor);
      }
    }
  }

  if (
    params.actor &&
    mergedDates.sentToStitchingDate &&
    typeof params.updates.stitchingUnitName === 'string' &&
    params.updates.stitchingUnitName.trim() !== (currentDates.stitchingUnitName || '').trim()
  ) {
    nextActors.sentToStitching = buildStageActor(params.actor);
  }

  order.stageActors = nextActors;
  order.markModified('stageActors');

  const saved = await recalculateAndSaveOrder(order);
  return formatOrderResponse(saved.order, saved.clothOrders);
}
