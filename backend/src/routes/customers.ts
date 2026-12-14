import { Router } from 'express';
import { z } from 'zod';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { requireAdmin } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { CustomerModel } from '../models/Customer';
import { OrderModel } from '../models/Order';
import { logActivity } from '../services/activityLogService';

const router = Router();
router.use(authenticate, requireAdmin);

const customerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(150),
  phone: z.string().trim().min(5, 'Phone number is required').max(30),
  address: z.string().trim().max(500).optional().default(''),
});

router.get('/', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const filter = search
      ? {
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { phone: { $regex: search, $options: 'i' } },
            { address: { $regex: search, $options: 'i' } },
          ],
        }
      : {};

    const customers = await CustomerModel.find(filter).sort({ createdAt: -1 });
    const customerIds = customers.map((c) => c._id);

    const orderStats = await OrderModel.aggregate<{
      _id: string;
      totalOrders: number;
      completedOrders: number;
      inProgressOrders: number;
      totalPieces: number;
    }>([
      { $match: { customerId: { $in: customerIds } } },
      {
        $group: {
          _id: { $toString: '$customerId' },
          totalOrders: { $sum: 1 },
          completedOrders: {
            $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] },
          },
          inProgressOrders: {
            $sum: { $cond: [{ $ne: ['$status', 'Completed'] }, 1, 0] },
          },
          totalPieces: { $sum: '$totalPieces' },
        },
      },
    ]);

    const statsMap = new Map(orderStats.map((s) => [s._id, s]));

    res.json({
      customers: customers.map((c) => ({
        ...c.toObject(),
        stats: statsMap.get(c._id.toString()) || {
          totalOrders: 0,
          completedOrders: 0,
          inProgressOrders: 0,
          totalPieces: 0,
        },
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(customerSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = req.body as z.infer<typeof customerSchema>;
    const customer = await CustomerModel.create(data);

    await logActivity({
      actor: req.user!,
      action: 'CREATE_CUSTOMER',
      entityType: 'Customer',
      entityId: customer._id.toString(),
      details: { name: customer.name },
    });

    res.status(201).json({ customer });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const customer = await CustomerModel.findById(req.params.id);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const orders = await OrderModel.find({ customerId: customer._id }).sort({
      orderReceivedDate: -1,
      createdAt: -1,
    });

    const totalOrders = orders.length;
    const completedOrders = orders.filter((o) => o.status === 'Completed').length;
    const inProgressOrders = orders.filter((o) => o.status !== 'Completed').length;
    const totalPiecesOrdered = orders.reduce((sum, o) => sum + o.totalPieces, 0);

    res.json({
      customer,
      stats: {
        totalOrders,
        completedOrders,
        inProgressOrders,
        totalPiecesOrdered,
      },
      orders,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', validateBody(customerSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = req.body as z.infer<typeof customerSchema>;
    const customer = await CustomerModel.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    });
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    // Keep denormalized customerName synchronized across existing orders
    await OrderModel.updateMany(
      { customerId: customer._id },
      { $set: { customerName: customer.name } }
    );

    await logActivity({
      actor: req.user!,
      action: 'UPDATE_CUSTOMER',
      entityType: 'Customer',
      entityId: customer._id.toString(),
      details: { name: customer.name },
    });

    res.json({ customer });
  } catch (err) {
    next(err);
  }
});

export default router;
