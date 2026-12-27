import { Router } from 'express';
import { Booking, Order } from '../models/index.js';
import { protect, authorize, branchScope } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';

const router = Router();
router.use(protect, branchScope, authorize('admin', 'superadmin'));

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const start = () => new Date(`${today()}T00:00:00.000+05:30`);

router.get('/bookings', asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ ...req.scopeFilter, status: 'WAITING', at: { $gte: start() } }).sort({ at: 1 }).lean();
  res.json({ success: true, data: { bookings } });
}));
router.post('/bookings', asyncHandler(async (req, res) => {
  const { name, phone, people, at } = req.body;
  // The form sends India time without a zone
  const when = new Date(`${at}:00+05:30`);
  if (!name?.trim() || !phone?.trim() || !(Number(people) >= 1) || Number.isNaN(+when)) throw new ApiError(400, 'Fill name, phone, people and time.');
  await Booking.create({ restaurantId: req.user.restaurantId, branchId: req.scopeFilter.branchId || req.user.branchId, name, phone, people, at: when });
  res.status(201).json({ success: true });
}));
router.patch('/bookings/:id', asyncHandler(async (req, res) => {
  if (!['SEATED', 'CANCELLED'].includes(req.body.status)) throw new ApiError(400, 'Wrong status.');
  const done = await Booking.findOneAndUpdate({ _id: req.params.id, ...req.scopeFilter }, { status: req.body.status });
  if (!done) throw new ApiError(404, 'Booking not found.');
  res.json({ success: true });
}));
router.get('/tokens', asyncHandler(async (req, res) => {
  const orders = await Order.find({ ...req.scopeFilter, createdAt: { $gte: start() }, status: { $in: ['CONFIRMED', 'PREPARING', 'READY'] } }).select('orderNo status').sort({ createdAt: 1 }).lean();
  res.json({ success: true, data: { orders } });
}));
export default router;
