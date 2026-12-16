import { Router } from 'express';
import { z } from 'zod';
import { formatDateDisplay, PRODUCTION_STAGES_ORDER, toDateOnlyKey } from '@garment/shared';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { requireAdmin } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { CustomerModel } from '../models/Customer';
import { OrderModel } from '../models/Order';
import { ClothOrderModel } from '../models/ClothOrder';
import {
  buildStageActor,
  cloneStageActors,
  formatOrderResponse,
  recalculateAndSaveOrder,
  updateOrderStages,
} from '../services/orderWorkflowService';
import { logActivity } from '../services/activityLogService';

const router = Router();
router.use(authenticate, requireAdmin);

const createOrderSchema = z.object({
  customerId: z.string().optional(),
  newCustomer: z
    .object({
      name: z.string().trim().min(1),
      phone: z.string().trim().min(5),
      address: z.string().trim().optional().default(''),
    })
    .optional(),
  orderReceivedDate: z.string().min(1, 'Order received date is required'),
  lotNumber: z.string().trim().min(1, 'Lot number is required').max(80),
  designNumber: z.string().trim().min(1, 'Design number is required').max(80),
  itemName: z.string().trim().min(1, 'Item name is required').max(150),
  totalPieces: z.coerce.number().int().min(1, 'Total pieces must be at least 1'),
  notes: z.string().trim().max(1000).optional().default(''),
});

const updateOrderMetaSchema = z.object({
  customerId: z.string().min(1).optional(),
  lotNumber: z.string().trim().min(1).max(80).optional(),
  designNumber: z.string().trim().min(1).max(80).optional(),
  itemName: z.string().trim().min(1).max(150).optional(),
  totalPieces: z.coerce.number().int().min(1).optional(),
  notes: z.string().trim().max(1000).optional(),
});

const updateStagesSchema = z.object({
  orderReceivedDate: z.string().optional(),
  clothReceivedDate: z.string().nullable().optional(),
  machineStartDate: z.string().nullable().optional(),
  machineCompletionDate: z.string().nullable().optional(),
  alterCompletionDate: z.string().nullable().optional(),
  sentToStitchingDate: z.string().nullable().optional(),
  stitchingUnitName: z.string().max(150).optional(),
  receivedFromStitchingDate: z.string().nullable().optional(),
  readyForDeliveryDate: z.string().nullable().optional(),
  finalDeliveryDate: z.string().nullable().optional(),
  cascadeClear: z.boolean().optional().default(false),
});

const createClothSchema = z.object({
  clothOrderDate: z.string().min(1, 'Cloth order date is required'),
  supplierName: z.string().trim().min(1, 'Supplier/Buyer name is required').max(150),
  color: z.string().trim().min(1, 'Color is required').max(80),
  meters: z.coerce.number().positive('Meters must be greater than 0'),
  clothReceivedDate: z.string().nullable().optional(),
});

const receiveClothSchema = z.object({
  clothReceivedDate: z.string().optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const stage = String(req.query.stage || '').trim();

    const query: Record<string, unknown> = {};
    if (search) {
      query.$or = [
        { customerName: { $regex: search, $options: 'i' } },
        { lotNumber: { $regex: search, $options: 'i' } },
        { designNumber: { $regex: search, $options: 'i' } },
        { itemName: { $regex: search, $options: 'i' } },
      ];
    }
    if (status && ['Not Started', 'In Progress', 'Completed'].includes(status)) {
      query.status = status;
    }
    if (stage && PRODUCTION_STAGES_ORDER.includes(stage as (typeof PRODUCTION_STAGES_ORDER)[number])) {
      query.currentStage = stage;
    }

    const orders = await OrderModel.find(query).sort({ updatedAt: -1 });
    const orderIds = orders.map((o) => o._id);
    const clothDocs = await ClothOrderModel.find({ orderId: { $in: orderIds } }).sort({
      clothOrderDate: 1,
    });

    const clothMap = new Map<string, typeof clothDocs>();
    for (const c of clothDocs) {
      const key = c.orderId.toString();
      if (!clothMap.has(key)) clothMap.set(key, []);
      clothMap.get(key)!.push(c);
    }

    res.json({
      orders: orders.map((o) => formatOrderResponse(o, clothMap.get(o._id.toString()) || [])),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(createOrderSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const payload = req.body as z.infer<typeof createOrderSchema>;
    let customer = null;

    if (payload.customerId) {
      customer = await CustomerModel.findById(payload.customerId);
    } else if (payload.newCustomer) {
      customer = await CustomerModel.create(payload.newCustomer);
    }

    if (!customer) {
      res.status(400).json({ error: 'Valid existing customer or new customer details required.' });
      return;
    }

    const dateKey = toDateOnlyKey(payload.orderReceivedDate);
    if (!dateKey) {
      res.status(400).json({ error: 'Invalid order received date.' });
      return;
    }

    const order = await OrderModel.create({
      customerId: customer._id,
      customerName: customer.name,
      lotNumber: payload.lotNumber,
      designNumber: payload.designNumber,
      itemName: payload.itemName,
      totalPieces: payload.totalPieces,
      notes: payload.notes || '',
      orderReceivedDate: new Date(`${dateKey}T00:00:00.000Z`),
      stageActors: {
        orderReceived: buildStageActor(req.user!),
      },
      currentStage: 'Waiting for Cloth',
      status: 'Not Started',
      progressPercentage: 11,
    });

    await logActivity({
      actor: req.user!,
      action: 'CREATE_ORDER',
      entityType: 'Order',
      entityId: order._id.toString(),
      details: { lotNumber: order.lotNumber, designNumber: order.designNumber },
    });

    res.status(201).json({ order: formatOrderResponse(order, []) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const order = await OrderModel.findById(req.params.id).populate(
      'customerId',
      'name phone address'
    );
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const clothOrders = await ClothOrderModel.find({ orderId: order._id }).sort({
      clothOrderDate: 1,
      createdAt: 1,
    });
    res.json({ order: formatOrderResponse(order, clothOrders) });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/:id',
  validateBody(updateOrderMetaSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof updateOrderMetaSchema>;
      const order = await OrderModel.findById(req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      if (payload.customerId) {
        const customer = await CustomerModel.findById(payload.customerId);
        if (!customer) {
          res.status(400).json({ error: 'Customer not found.' });
          return;
        }
        order.customerId = customer._id;
        order.customerName = customer.name;
      }
      if (payload.lotNumber !== undefined) order.lotNumber = payload.lotNumber;
      if (payload.designNumber !== undefined) order.designNumber = payload.designNumber;
      if (payload.itemName !== undefined) order.itemName = payload.itemName;
      if (payload.totalPieces !== undefined) order.totalPieces = payload.totalPieces;
      if (payload.notes !== undefined) order.notes = payload.notes;

      const saved = await recalculateAndSaveOrder(order);

      await logActivity({
        actor: req.user!,
        action: 'UPDATE_ORDER',
        entityType: 'Order',
        entityId: order._id.toString(),
        details: { lotNumber: order.lotNumber },
      });

      res.json({ order: formatOrderResponse(saved.order, saved.clothOrders) });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/stages',
  validateBody(updateStagesSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof updateStagesSchema>;
      const updated = await updateOrderStages({
        orderId: String(req.params.id),
        updates: payload,
        cascadeClear: payload.cascadeClear,
        actor: req.user!,
      });

      await logActivity({
        actor: req.user!,
        action: 'UPDATE_ORDER_STAGES',
        entityType: 'Order',
        entityId: String(req.params.id),
        details: { currentStage: updated.currentStage, status: updated.status },
      });

      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/cloth',
  validateBody(createClothSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const order = await OrderModel.findById(req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const payload = req.body as z.infer<typeof createClothSchema>;
      const orderDateKey = toDateOnlyKey(payload.clothOrderDate);
      if (!orderDateKey) {
        res.status(400).json({ error: 'Invalid cloth order date.' });
        return;
      }

      const orderRecKey = toDateOnlyKey(order.orderReceivedDate)!;
      if (orderDateKey < orderRecKey) {
        res.status(400).json({
          error: `Cloth Order Date (${formatDateDisplay(orderDateKey)}) cannot be earlier than Order Received Date (${formatDateDisplay(orderRecKey)}).`,
        });
        return;
      }

      let receivedDate: Date | null = null;
      let isReceived = false;
      if (payload.clothReceivedDate) {
        const recKey = toDateOnlyKey(payload.clothReceivedDate);
        if (!recKey || recKey < orderDateKey) {
          res.status(400).json({
            error: 'Cloth Received Date cannot be earlier than Cloth Order Date.',
          });
          return;
        }
        receivedDate = new Date(`${recKey}T00:00:00.000Z`);
        isReceived = true;
      }

      await ClothOrderModel.create({
        orderId: order._id,
        clothOrderDate: new Date(`${orderDateKey}T00:00:00.000Z`),
        supplierName: payload.supplierName,
        color: payload.color,
        meters: payload.meters,
        clothReceivedDate: receivedDate,
        isReceived,
      });

      // Adding a new unreceived cloth resets Stage 3 completion if not yet on machine
      const nextActors = cloneStageActors(order);
      nextActors.clothOrdered = buildStageActor(req.user!);
      if (!isReceived && order.clothReceivedDate && !order.machineStartDate) {
        order.clothReceivedDate = null;
        nextActors.clothReceived = undefined;
      }
      order.stageActors = nextActors;
      order.markModified('stageActors');

      const saved = await recalculateAndSaveOrder(order);

      await logActivity({
        actor: req.user!,
        action: 'ADD_CLOTH_ORDER',
        entityType: 'Order',
        entityId: order._id.toString(),
        details: { supplierName: payload.supplierName, meters: payload.meters },
      });

      res.status(201).json({ order: formatOrderResponse(saved.order, saved.clothOrders) });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/cloth/:clothId/receive',
  validateBody(receiveClothSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const order = await OrderModel.findById(req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const cloth = await ClothOrderModel.findOne({
        _id: req.params.clothId,
        orderId: order._id,
      });
      if (!cloth) {
        res.status(404).json({ error: 'Cloth entry not found.' });
        return;
      }

      const payload = req.body as z.infer<typeof receiveClothSchema>;
      const dateKey =
        toDateOnlyKey(payload.clothReceivedDate) || new Date().toISOString().slice(0, 10);
      const clothOrderKey = toDateOnlyKey(cloth.clothOrderDate)!;
      if (dateKey < clothOrderKey) {
        res.status(400).json({
          error: `Cloth Received Date (${formatDateDisplay(dateKey)}) cannot be earlier than Cloth Order Date (${formatDateDisplay(clothOrderKey)}).`,
        });
        return;
      }

      cloth.clothReceivedDate = new Date(`${dateKey}T00:00:00.000Z`);
      cloth.isReceived = true;
      await cloth.save();

      const allCloths = await ClothOrderModel.find({ orderId: order._id });
      const allReceived = allCloths.length > 0 && allCloths.every((c) => c.isReceived);
      const nextActors = cloneStageActors(order);
      if (!nextActors.clothOrdered) {
        nextActors.clothOrdered = buildStageActor(req.user!);
      }
      if (allReceived && !order.clothReceivedDate) {
        // Auto-complete Stage 3 with the latest cloth received date
        const maxDate = allCloths.reduce((max, c) => {
          const k = toDateOnlyKey(c.clothReceivedDate) || dateKey;
          return k > max ? k : max;
        }, dateKey);
        order.clothReceivedDate = new Date(`${maxDate}T00:00:00.000Z`);
        nextActors.clothReceived = buildStageActor(req.user!);
      }
      order.stageActors = nextActors;
      order.markModified('stageActors');

      const saved = await recalculateAndSaveOrder(order);

      await logActivity({
        actor: req.user!,
        action: 'MARK_CLOTH_RECEIVED',
        entityType: 'ClothOrder',
        entityId: cloth._id.toString(),
        details: { orderId: order._id.toString(), dateKey },
      });

      res.json({ order: formatOrderResponse(saved.order, saved.clothOrders) });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id/cloth/:clothId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const order = await OrderModel.findById(req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const deleted = await ClothOrderModel.findOneAndDelete({
      _id: req.params.clothId,
      orderId: order._id,
    });
    if (!deleted) {
      res.status(404).json({ error: 'Cloth entry not found.' });
      return;
    }

    const remaining = await ClothOrderModel.find({ orderId: order._id });
    if (remaining.length === 0 && !order.machineStartDate) {
      order.clothReceivedDate = null;
      const nextActors = cloneStageActors(order);
      nextActors.clothOrdered = undefined;
      nextActors.clothReceived = undefined;
      order.stageActors = nextActors;
      order.markModified('stageActors');
    }
    const saved = await recalculateAndSaveOrder(order);
    res.json({ order: formatOrderResponse(saved.order, saved.clothOrders) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const order = await OrderModel.findByIdAndDelete(req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    await ClothOrderModel.deleteMany({ orderId: order._id });

    await logActivity({
      actor: req.user!,
      action: 'DELETE_ORDER',
      entityType: 'Order',
      entityId: order._id.toString(),
      details: { lotNumber: order.lotNumber },
    });

    res.json({ message: 'Order deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
