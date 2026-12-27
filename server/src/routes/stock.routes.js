import { Router } from 'express';
import { Supplier, Purchase, Ingredient } from '../models/index.js';
import { protect, authorize, branchScope } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';

const router = Router();
router.use(protect, branchScope, authorize('admin', 'superadmin'));

const owner = (req) => {
  const restaurantId = req.user.restaurantId;
  const branchId = req.scopeFilter.branchId || req.user.branchId;
  if (!restaurantId || !branchId) throw new ApiError(400, 'Log in as a hotel admin with a branch.');
  return { restaurantId, branchId };
};
const num = (v, min = 0) => {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n) || n < min) throw new ApiError(400, 'Enter a valid number.');
  return n;
};
const FACTOR = { kg: ['g', 1000], g: ['g', 1], l: ['ml', 1000], ml: ['ml', 1], pcs: ['pcs', 1] };
const convert = (qty, from, to) => {
  if (!FACTOR[from] || FACTOR[from][0] !== FACTOR[to][0]) throw new ApiError(400, `Cannot change ${from} into ${to}.`);
  return (qty * FACTOR[from][1]) / FACTOR[to][1];
};
const move = (ing, type, next, reason, by) => {
  const balanceAfter = Number(next.toFixed(3));
  ing.movements.push({ type, delta: Number((balanceAfter - ing.currentStock).toFixed(3)), balanceAfter, reason, by });
  ing.currentStock = balanceAfter;
};

router.get('/', asyncHandler(async (req, res) => {
  const o = owner(req);
  const [suppliers, purchases] = await Promise.all([
    Supplier.find(o).sort({ name: 1 }).lean(),
    Purchase.find(o).sort({ createdAt: -1 }).lean(),
  ]);
  res.json({ success: true, data: { suppliers, purchases } });
}));

router.post('/suppliers', asyncHandler(async (req, res) => {
  const { name, phone, gstin } = req.body;
  if (!name?.trim()) throw new ApiError(400, 'Supplier name is required.');
  await Supplier.create({ ...owner(req), name, phone, gstin });
  res.status(201).json({ success: true });
}));

router.post('/purchases', asyncHandler(async (req, res) => {
  const o = owner(req);
  const { supplierId, billNo, lines = [] } = req.body;
  if (!(await Supplier.exists({ _id: supplierId, ...o }))) throw new ApiError(400, 'Choose a supplier.');
  if (!lines.length) throw new ApiError(400, 'Add at least one item.');
  // Check every line before changing any stock
  const ready = [];
  const docs = new Map();
  for (const l of lines) {
    const ing = docs.get(l.ingredientId) || (await Ingredient.findOne({ _id: l.ingredientId, ...o }));
    if (!ing) throw new ApiError(400, 'Choose an ingredient in every row.');
    docs.set(l.ingredientId, ing);
    const qty = num(l.qty, 0.001);
    ready.push({ ing, qty, unit: l.unit, amount: num(l.amount), added: convert(qty, l.unit, ing.unit) });
  }
  const total = ready.reduce((s, l) => s + l.amount, 0);
  const paid = num(req.body.paid || 0);
  if (paid > total) throw new ApiError(400, 'Paid amount is more than the bill.');
  for (const l of ready) {
    const next = l.ing.currentStock + l.added;
    // Weighted average cost of old and new stock
    l.ing.costPerUnit = Number(((l.ing.currentStock * l.ing.costPerUnit + l.amount) / next).toFixed(4));
    move(l.ing, 'RESTOCK', next, `Purchase ${billNo || ''}`, req.user.name);
  }
  await Purchase.create({ ...o, supplierId, billNo, total, paid, by: req.user.name, lines: ready.map((l) => ({ ingredientId: l.ing._id, name: l.ing.name, qty: l.qty, unit: l.unit, amount: l.amount })) });
  for (const ing of docs.values()) await ing.save();
  res.status(201).json({ success: true });
}));

router.post('/purchases/:id/pay', asyncHandler(async (req, res) => {
  const p = await Purchase.findOne({ _id: req.params.id, ...owner(req) });
  if (!p) throw new ApiError(404, 'Purchase not found.');
  const amount = num(req.body.amount, 0.01);
  if (amount > p.total - p.paid + 0.001) throw new ApiError(400, 'Amount is more than the balance.');
  p.paid += amount;
  await p.save();
  res.json({ success: true });
}));

router.post('/count', asyncHandler(async (req, res) => {
  const o = owner(req);
  for (const c of req.body.counts || []) {
    const ing = await Ingredient.findOne({ _id: c.ingredientId, ...o });
    if (!ing) continue;
    move(ing, 'ADJUSTMENT', num(c.counted), 'Stock count', req.user.name);
    await ing.save();
  }
  res.json({ success: true });
}));

export default router;
