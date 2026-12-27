import { Router } from 'express';
import { MenuItem, User, Ingredient, WaiterCall, TableSession, Order, Payment, Restaurant, Table } from '../models/index.js';
import { Counter } from '../models/Counter.js';
import { protect, authorize, branchScope } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { randomUUID } from 'crypto';
import { logActivity } from '../services/activityLog.service.js';
import { ApiError } from '../utils/ApiError.js';
import { emitToBranch, emitToSession } from '../sockets/index.js';

const router = Router();
router.use(protect, branchScope, authorize('waiter', 'cashier', 'admin', 'superadmin'));

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sum = (list, fn) => r2(list.reduce((s, x) => s + (Number(fn(x)) || 0), 0));

const billFor = async (session) => {
  const [orders, payments, hotel] = await Promise.all([
    Order.find({ sessionId: session._id, status: { $nin: ['CANCELLED', 'REJECTED'] } }).lean(),
    Payment.find({ sessionId: session._id }).lean(),
    Restaurant.findById(session.restaurantId).lean(),
  ]);
  const done = payments.filter((p) => p.status === 'COMPLETED');
  const request = payments.filter((p) => p.status === 'PENDING').at(-1);
  const subtotal = sum(orders, (o) => o.subtotal);
  const tax = sum(orders, (o) => o.tax);
  const serviceCharge = sum(orders, (o) => o.serviceCharge);
  const discount = Math.max(r2((session.appliedCoupon?.discountAmount || 0) + (session.loyaltyDiscountAmount || 0)), sum(orders, (o) => o.discount));
  const total = Math.max(0, r2(subtotal + tax + serviceCharge - discount));
  // Tips are kept apart from the bill, so they never change the balance
  const paid = sum(done, (p) => p.amount - (p.tipAmount || 0));
  const cgst = r2(tax / 2);
  return {
    sessionId: session._id,
    invoiceNo: session.invoiceNo,
    coupon: session.appliedCoupon?.code || '',
    isParcel: session.tableId?.section === 'Parcel',
    table: session.tableId?.name || '-',
    hotel: { name: hotel?.name || '', address: hotel?.address || hotel?.settings?.address || '', gstin: hotel?.gstin || hotel?.settings?.gstin || '', footer: hotel?.settings?.receiptFooter || 'Thank you!' },
    items: orders.flatMap((o) => o.items.filter((i) => !['CANCELLED', 'REJECTED'].includes(i.status)).map((i) => ({ name: i.variant?.name ? `${i.name} (${i.variant.name})` : i.name, qty: i.qty, price: i.price }))),
    subtotal, cgst, sgst: r2(tax - cgst), serviceCharge, discount, total, paid,
    due: Math.max(0, r2(total - paid)),
    request: request ? { method: request.method, tip: request.tipAmount || 0, phone: request.billPhone || '' } : null,
  };
};

const findSession = async (req) => {
  const session = await TableSession.findOne({ _id: req.params.id, ...req.scopeFilter, status: 'OPEN' }).populate('tableId', 'name section');
  if (!session) throw new ApiError(404, 'This table is already closed.');
  return session;
};

router.get('/', asyncHandler(async (req, res) => {
  const sessions = await TableSession.find({ ...req.scopeFilter, status: 'OPEN' }).populate('tableId', 'name section');
  const bills = (await Promise.all(sessions.map(billFor))).filter((b) => b.items.length);
  res.json({ success: true, data: { bills } });
}));

// Everything the owner's home screen needs, for today (India time)
router.get('/home', authorize('admin', 'superadmin'), asyncHandler(async (req, res) => {
  const scope = req.scopeFilter;
  const start = new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}T00:00:00.000+05:30`);
  const [orders, payments, sessions, calls, stock, menu, tables, staff, anyOrder] = await Promise.all([
    Order.find({ ...scope, createdAt: { $gte: start }, status: { $nin: ['CANCELLED', 'REJECTED'] } }).lean(),
    Payment.find({ ...scope, status: 'COMPLETED', paidAt: { $gte: start } }).lean(),
    TableSession.find({ ...scope, status: 'OPEN' }).populate('tableId', 'name section'),
    WaiterCall.countDocuments({ ...scope, status: { $ne: 'RESOLVED' }, createdAt: { $gte: start } }),
    Ingredient.find(scope).select('currentStock lowStockThreshold').lean(),
    MenuItem.exists(scope),
    Table.exists({ ...scope, section: { $ne: 'Parcel' } }),
    User.countDocuments({ ...scope }),
    Order.exists(scope),
  ]);
  const bills = (await Promise.all(sessions.map(billFor))).filter((b) => b.items.length);
  const methods = { CASH: 0, UPI: 0, CARD: 0, OTHER: 0 };
  for (const p of payments) {
    const key = p.method in methods ? p.method : 'OTHER';
    methods[key] = r2(methods[key] + p.amount);
  }
  const dishes = new Map();
  for (const o of orders) {
    for (const i of o.items) {
      if (!['CANCELLED', 'REJECTED'].includes(i.status)) dishes.set(i.name, (dishes.get(i.name) || 0) + i.qty);
    }
  }
  res.json({ success: true, data: {
    collected: sum(payments, (p) => p.amount),
    tips: sum(payments, (p) => p.tipAmount),
    methods,
    orders: orders.length,
    waiting: sum(bills, (b) => b.due),
    billsWaiting: bills.filter((b) => b.request).length,
    calls,
    late: orders.filter((o) => ['PLACED', 'CONFIRMED', 'PREPARING'].includes(o.status) && Date.now() - new Date(o.createdAt) > 15 * 60000).length,
    lowStock: stock.filter((i) => i.currentStock <= i.lowStockThreshold).length,
    top: [...dishes].map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty).slice(0, 5),
    setup: { menu: Boolean(menu), tables: Boolean(tables), staff: staff > 1, order: Boolean(anyOrder) },
  } });
}));

// Gives the bill a running number the first time it is printed or sent
router.post('/:id/number', asyncHandler(async (req, res) => {
  const session = await findSession(req);
  if (!session.invoiceNo) {
    const now = new Date(Date.now() + 5.5 * 3600000);
    const year = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    const fy = `${String(year).slice(2)}${String(year + 1).slice(2)}`;
    const c = await Counter.findOneAndUpdate({ key: `bill:${session.branchId}:${fy}` }, { $inc: { seq: 1 } }, { new: true, upsert: true, setDefaultsOnInsert: true });
    session.invoiceNo = `${fy}-${c.seq}`;
    await session.save();
  }
  let duplicate = false;
  if (req.body?.print) {
    duplicate = session.printCount > 0;
    const reason = String(req.body.reason || '').trim();
    if (duplicate && req.user.role === 'waiter') throw new ApiError(403, 'Ask the cashier to print this bill again.');
    if (duplicate && !reason) return res.json({ success: true, data: { needReason: true } });
    session.printCount += 1;
    await session.save();
    if (duplicate) await logActivity({ branchId: session.branchId, userId: req.user._id, actorRole: req.user.role, action: `Bill ${session.invoiceNo} reprinted: ${reason}`, entityType: 'Bill', entityId: session._id });
  }
  res.json({ success: true, data: { bill: { ...(await billFor(session)), duplicate } } });
}));

// Sends by itself only when the hotel has a WhatsApp Business API account
router.post('/:id/whatsapp', asyncHandler(async (req, res) => {
  const { WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_TEMPLATE = 'bill_receipt', WHATSAPP_API_VERSION = 'v26.0' } = process.env;
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_ID) return res.json({ success: true, data: { sent: false } });
  const phone = String(req.body.phone || '');
  if (!/^\d{10}$/.test(phone)) throw new ApiError(400, 'Enter the 10 digit mobile number.');
  const bill = await billFor(await findSession(req));
  const reply = await fetch(`https://graph.facebook.com/${WHATSAPP_API_VERSION}/${WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: `91${phone}`,
      type: 'template',
      template: {
        name: WHATSAPP_TEMPLATE,
        language: { code: 'en' },
        components: [{ type: 'body', parameters: [bill.hotel.name, bill.invoiceNo || '-', bill.table, bill.total.toFixed(2)].map((text) => ({ type: 'text', text: String(text) })) }],
      },
    }),
  });
  if (!reply.ok) {
    const info = await reply.json().catch(() => ({}));
    throw new ApiError(502, `WhatsApp: ${info.error?.message || 'message not sent'}`);
  }
  res.json({ success: true, data: { sent: true } });
}));

// Gives a free parcel counter, making a new one when all are busy
router.post('/parcel', asyncHandler(async (req, res) => {
  const branchId = req.scopeFilter.branchId || req.user.branchId;
  const restaurantId = req.user.restaurantId;
  if (!branchId || !restaurantId) throw new ApiError(400, 'Log in as staff of a branch.');
  const parcels = await Table.find({ branchId, section: 'Parcel' });
  const busy = new Set((await TableSession.find({ branchId, status: 'OPEN' })).map((s) => String(s.tableId)));
  const table = parcels.find((t) => !busy.has(String(t._id)))
    || (await Table.create({ restaurantId, branchId, section: 'Parcel', name: `Parcel ${parcels.length + 1}`, seats: 1, qrToken: randomUUID() }));
  res.json({ success: true, data: { table } });
}));

router.post('/:id/pay', asyncHandler(async (req, res) => {
  const session = await findSession(req);
  const bill = await billFor(session);
  const { method } = req.body;
  const amount = r2(req.body.amount);
  const tip = r2(req.body.tip);
  if (!['CASH', 'UPI', 'CARD'].includes(method)) throw new ApiError(400, 'Choose Cash, UPI or Card.');
  if (!(amount > 0) || amount > bill.due + 0.01 || tip < 0) throw new ApiError(400, `Amount must be between 1 and ${bill.due}.`);
  await Payment.deleteMany({ sessionId: session._id, status: 'PENDING' });
  await Payment.create({
    restaurantId: session.restaurantId, branchId: session.branchId, sessionId: session._id, tableId: session.tableId?._id,
    amount: r2(amount + tip), tipAmount: tip, method, status: 'COMPLETED', collectedBy: req.user._id, paidAt: new Date(),
  });
  session.tipAmount = r2((session.tipAmount || 0) + tip);
  const full = amount >= bill.due - 0.01;
  if (full && !bill.isParcel) {
    await Order.updateMany({ sessionId: session._id, status: { $nin: ['CANCELLED', 'REJECTED'] } }, { $set: { status: 'PAID' } });
  }
  if (full) {
    session.status = 'CLOSED';
    session.closedAt = new Date();
  }
  await session.save();
  if (full) {
    const table = await Table.findByIdAndUpdate(session.tableId?._id, { status: 'EMPTY', currentSessionId: null }, { new: true });
    if (table) emitToBranch(session.branchId, 'table:updated', { table });
    emitToSession(session._id, 'session:closed', { sessionId: session._id });
    emitToBranch(session.branchId, 'bill:paid', { sessionId: session._id });
  }
  emitToBranch(session.branchId, 'payment:completed', { sessionId: session._id });
  res.json({ success: true, data: { full } });
}));

export default router;
