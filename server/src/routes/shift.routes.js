import { Router } from 'express';
import { Shift, Payment } from '../models/index.js';
import { protect, authorize, branchScope } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';

const router = Router();
router.use(protect, branchScope, authorize('cashier', 'admin', 'superadmin'));

const branchOf = (req) => req.query.branchId || req.body?.branchId || req.user.branchId;
const money = (v) => {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n) || n < 0) throw new ApiError(400, 'Enter a valid amount.');
  return n;
};
const expected = async (shift) => {
  const cash = await Payment.find({ branchId: shift.branchId, method: 'CASH', status: 'COMPLETED', paidAt: { $gte: shift.createdAt } }).lean();
  const sales = cash.reduce((s, p) => s + p.amount, 0);
  const net = shift.movements.reduce((s, m) => s + (m.type === 'IN' ? m.amount : -m.amount), 0);
  return Math.round((shift.openingCash + sales + net) * 100) / 100;
};
const current = async (req) => {
  const shift = await Shift.findOne({ branchId: branchOf(req), closedAt: null });
  if (!shift) throw new ApiError(404, 'No open shift.');
  return shift;
};

router.get('/current', asyncHandler(async (req, res) => {
  const shift = await Shift.findOne({ branchId: branchOf(req), closedAt: null });
  res.json({ success: true, data: { shift, expectedCash: shift ? await expected(shift) : 0 } });
}));
router.post('/open', asyncHandler(async (req, res) => {
  if (await Shift.exists({ branchId: branchOf(req), closedAt: null })) throw new ApiError(409, 'A shift is already open.');
  await Shift.create({ restaurantId: req.user.restaurantId, branchId: branchOf(req), openedBy: req.user.name, openingCash: money(req.body.amount) });
  res.status(201).json({ success: true });
}));
router.post('/movement', asyncHandler(async (req, res) => {
  const shift = await current(req);
  const { type, reason } = req.body;
  if (!reason?.trim()) throw new ApiError(400, 'Reason is required.');
  shift.movements.push({ type, reason, amount: money(req.body.amount), by: req.user.name });
  await shift.save();
  res.json({ success: true });
}));
router.post('/close', asyncHandler(async (req, res) => {
  const shift = await current(req);
  shift.countedCash = money(req.body.amount);
  shift.expectedCash = await expected(shift);
  shift.closedAt = new Date();
  shift.closedBy = req.user.name;
  await shift.save();
  res.json({ success: true, data: { difference: shift.countedCash - shift.expectedCash } });
}));
export default router;
