import { Order, Payment, TableSession, Ingredient, MenuItem, Customer, Feedback, ActivityLog, Shift, Table, User, Purchase, Supplier } from '../models/index.js';

const IST = 'Asia/Kolkata';
const day = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: IST });
const time = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: IST }) : '');
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sum = (list, fn) => r2(list.reduce((s, x) => s + (Number(fn(x)) || 0), 0));
const dead = (s) => ['CANCELLED', 'REJECTED'].includes(s);
const group = (list, key, init, add) => {
  const map = new Map();
  for (const x of list) {
    const k = key(x);
    if (!map.has(k)) map.set(k, init(x, k));
    add(map.get(k), x);
  }
  return [...map.values()].map((row) => Object.fromEntries(Object.entries(row).map(([c, v]) => [c, typeof v === 'number' ? r2(v) : v])));
};

// Each context loads data for the chosen branch and dates
export const makeContext = (scope, range) => {
  const find = (Model, field = 'createdAt') => Model.find({ ...scope, [field]: range }).sort({ [field]: 1 });
  // Coupon and loyalty discounts are saved on the table bill, so share them across its orders
  const allOrders = async () => {
    const list = await find(Order).populate('tableId', 'name section').lean();
    const sessions = await TableSession.find({ ...scope, _id: { $in: list.map((o) => o.sessionId) } }).lean();
    for (const s of sessions) {
      const mine = list.filter((o) => String(o.sessionId) === String(s._id) && !dead(o.status));
      const subtotal = sum(mine, (o) => o.subtotal);
      const discount = Math.min(subtotal, Math.max((s.appliedCoupon?.discountAmount || 0) + (s.loyaltyDiscountAmount || 0), sum(mine, (o) => o.discount)));
      for (const o of mine) {
        o.discount = subtotal ? (discount * o.subtotal) / subtotal : 0;
        o.total = o.subtotal + o.tax + (o.serviceCharge || 0) - o.discount;
      }
    }
    return list;
  };
  const orders = async () => (await allOrders()).filter((o) => !dead(o.status));
  const items = async () => (await orders()).flatMap((o) => o.items.filter((i) => !dead(i.status)).map((i) => ({ ...i, order: o })));
  const payments = (status = 'COMPLETED', field = 'paidAt') =>
    find(Payment, field).where({ status }).populate({ path: 'collectedBy', select: 'name', model: User }).populate({ path: 'tableId', select: 'name', model: Table }).lean();
  return { scope, find, allOrders, orders, items, payments };
};

const sales = (list, key, label) =>
  group(list, key, (_, k) => ({ [label]: k, Orders: 0, Subtotal: 0, Discount: 0, Tax: 0, Total: 0 }), (row, o) => {
    row.Orders += 1; row.Subtotal += o.subtotal; row.Discount += o.discount || 0; row.Tax += o.tax; row.Total += o.total;
  });
const itemRows = (list, key, label) =>
  group(list, key, (_, k) => ({ [label]: k, Qty: 0, Amount: 0 }), (row, i) => {
    row.Qty += i.qty; row.Amount += i.price * i.qty;
  }).sort((a, b) => b.Amount - a.Amount);

export const REPORTS = {
  'day-summary': ['Sales', 'Day-wise summary', async (c) => sales(await c.orders(), (o) => day(o.createdAt), 'Date')],
  orders: ['Sales', 'Order-wise sales', async (c) => (await c.orders()).map((o) => ({ Time: time(o.createdAt), Order: o.orderNo, Table: o.tableId?.name, Status: o.status, Subtotal: o.subtotal, Discount: r2(o.discount), Tax: o.tax, Total: o.total }))],
  items: ['Sales', 'Item-wise sales', async (c) => itemRows(await c.items(), (i) => i.name, 'Item')],
  categories: ['Sales', 'Category-wise sales', async (c) => {
    const menu = await MenuItem.find(c.scope).populate('categoryId', 'name').lean();
    const names = new Map(menu.map((m) => [String(m._id), m.categoryId?.name?.en || m.categoryId?.name]));
    return itemRows(await c.items(), (i) => names.get(String(i.menuItemId)) || 'Other', 'Category');
  }],
  variants: ['Sales', 'Variant and add-on sales', async (c) => itemRows((await c.items()).flatMap((i) => [
    ...(i.variant?.name ? [{ label: `${i.name} (${i.variant.name})`, qty: i.qty, price: i.price }] : []),
    ...(i.addons || []).map((a) => ({ label: `Add-on: ${a.name}`, qty: i.qty, price: a.price })),
  ]), (x) => x.label, 'Variant / Add-on')],
  hours: ['Sales', 'Hour-wise sales', async (c) => sales(await c.orders(), (o) => new Date(o.createdAt).toLocaleTimeString('en-GB', { timeZone: IST }).slice(0, 2) + ':00', 'Hour').sort((a, b) => a.Hour.localeCompare(b.Hour))],
  tables: ['Sales', 'Table and area sales', async (c) => sales(await c.orders(), (o) => `${o.tableId?.section || '-'} / ${o.tableId?.name || '-'}`, 'Area / Table')],

  payments: ['Money', 'Payment transactions', async (c) => (await c.payments()).map((p) => ({ Time: time(p.paidAt), Table: p.tableId?.name, Method: p.method, Amount: p.amount, Tip: p.tipAmount, 'Collected by': p.collectedBy?.name || '-' }))],
  'payment-modes': ['Money', 'Payment mode summary', async (c) => group(await c.payments(), (p) => p.method, (p) => ({ Method: p.method, Payments: 0, Amount: 0, Tips: 0 }), (row, p) => { row.Payments += 1; row.Amount += p.amount; row.Tips += p.tipAmount; })],
  cashiers: ['Money', 'Biller-wise collection', async (c) => group(await c.payments(), (p) => p.collectedBy?.name || 'Online / not recorded', (p, k) => ({ Biller: k, Payments: 0, Amount: 0 }), (row, p) => { row.Payments += 1; row.Amount += p.amount; })],
  gst: ['Money', 'GST summary (from orders)', async (c) => group(await c.orders(), (o) => day(o.createdAt), (_, k) => ({ Date: k, 'Taxable value': 0, CGST: 0, SGST: 0, 'Total tax': 0 }), (row, o) => { row['Taxable value'] += o.subtotal - (o.discount || 0); row.CGST += o.tax / 2; row.SGST += o.tax / 2; row['Total tax'] += o.tax; })],
  discounts: ['Money', 'Discounts and coupons (closed tables)', async (c) => (await c.find(TableSession, 'closedAt').populate('tableId', 'name').lean())
    .filter((s) => s.appliedCoupon?.discountAmount || s.loyaltyDiscountAmount)
    .map((s) => ({ Time: time(s.closedAt), Invoice: s.invoiceNo, Table: s.tableId?.name, Coupon: s.appliedCoupon?.code || '-', 'Coupon discount': s.appliedCoupon?.discountAmount || 0, 'Loyalty discount': s.loyaltyDiscountAmount }))],
  refunds: ['Money', 'Refunds', async (c) => (await c.payments('REFUNDED', 'refundedAt')).map((p) => ({ Time: time(p.refundedAt), Table: p.tableId?.name, Method: p.method, Amount: p.amount, Reason: p.refundReason }))],
  drawer: ['Money', 'Cash drawer shifts', async (c) => (await c.find(Shift).lean()).map((s) => ({ Opened: time(s.createdAt), 'Opened by': s.openedBy, Closed: time(s.closedAt), 'Opening cash': s.openingCash, 'Cash in': sum(s.movements.filter((m) => m.type === 'IN'), (m) => m.amount), 'Cash out': sum(s.movements.filter((m) => m.type === 'OUT'), (m) => m.amount), Expected: s.expectedCash, Counted: s.countedCash, Difference: s.closedAt ? r2(s.countedCash - s.expectedCash) : '' }))],

  cancelled: ['Control', 'Cancelled and rejected orders', async (c) => (await c.allOrders()).filter((o) => dead(o.status)).map((o) => ({ Time: time(o.createdAt), Order: o.orderNo, Table: o.tableId?.name, Status: o.status, Total: o.total, Reason: o.cancelReason || o.rejectReason, By: o.events.findLast((e) => dead(e.to))?.by }))],
  voided: ['Control', 'Voided items', async (c) => (await c.allOrders()).flatMap((o) => o.items.filter((i) => dead(i.status)).map((i) => ({ Time: time(o.createdAt), Order: o.orderNo, Item: i.name, Qty: i.qty, Amount: r2(i.price * i.qty) })))],
  actions: ['Control', 'Staff actions', async (c) => (await c.find(ActivityLog).populate({ path: 'userId', select: 'name', model: User }).lean()).map((a) => ({ Time: time(a.createdAt), Staff: a.userId?.name || '-', Role: a.actorRole, Action: a.action, Type: a.entityType }))],

  waiters: ['Staff', 'Order confirmation by staff', async (c) => group(await c.orders(), (o) => o.events.find((e) => e.to === 'CONFIRMED')?.by || 'Not confirmed', (_, k) => ({ Staff: k, Orders: 0, Value: 0 }), (row, o) => { row.Orders += 1; row.Value += o.total; })],
  kitchen: ['Staff', 'Kitchen preparation time', async (c) => (await c.orders()).flatMap((o) => {
    const a = o.events.find((e) => e.to === 'PREPARING');
    const b = o.events.find((e) => e.to === 'READY');
    return a && b ? [{ Time: time(o.createdAt), Order: o.orderNo, Items: o.items.map((i) => i.name).join(', '), Minutes: r2((b.at - a.at) / 60000) }] : [];
  })],

  tips: ['Staff', 'Waiter tips', async (c) => {
    const paid = (await c.payments()).filter((p) => p.tipAmount > 0);
    const served = await Order.find({ ...c.scope, sessionId: { $in: paid.map((p) => p.sessionId) } }).lean();
    const waitersOf = (orders, status) => [...new Set(orders.flatMap((o) => o.events.filter((e) => (!status || e.to === status) && e.by?.endsWith('(waiter)')).map((e) => e.by.replace(' (waiter)', ''))))];
    const all = await c.allOrders();
    const rows = new Map();
    const row = (name) => {
      if (!rows.has(name)) rows.set(name, { Waiter: name, 'Tables with tip': 0, 'Own table tip ₹': 0, 'Equal share ₹': 0 });
      return rows.get(name);
    };
    const perDay = new Map();
    for (const p of paid) {
      const mine = served.filter((o) => String(o.sessionId) === String(p.sessionId));
      // Who served the food; if nobody marked it, who confirmed the order
      let names = waitersOf(mine, 'SERVED');
      if (!names.length) names = waitersOf(mine, 'CONFIRMED');
      if (!names.length) names = ['Not assigned'];
      for (const n of names) {
        row(n)['Tables with tip'] += 1;
        row(n)['Own table tip ₹'] += p.tipAmount / names.length;
      }
      perDay.set(day(p.paidAt), (perDay.get(day(p.paidAt)) || 0) + p.tipAmount);
    }
    // Pool: each day's tips split equally between the waiters who worked that day
    for (const [date, total] of perDay) {
      let team = waitersOf(all.filter((o) => day(o.createdAt) === date));
      if (!team.length) team = ['Not assigned'];
      for (const n of team) row(n)['Equal share ₹'] += total / team.length;
    }
    return [...rows.values()].map((r) => ({ ...r, 'Own table tip ₹': r2(r['Own table tip ₹']), 'Equal share ₹': r2(r['Equal share ₹']) }));
  }],

  stock: ['Stock', 'Current stock and value', async (c) => (await Ingredient.find(c.scope).lean()).map((i) => ({ Ingredient: i.name, Stock: i.currentStock, Unit: i.unit, 'Cost per unit': i.costPerUnit, Value: r2(i.currentStock * i.costPerUnit), Status: i.currentStock <= i.lowStockThreshold ? 'LOW' : 'OK' }))],
  movements: ['Stock', 'Consumption, restock and wastage', async (c, range) => (await Ingredient.find(c.scope).lean()).flatMap((i) => i.movements.filter((m) => m.at >= range.$gte && m.at <= range.$lte).map((m) => ({ Time: time(m.at), Ingredient: i.name, Type: m.type, Change: r2(m.delta), Unit: i.unit, Balance: m.balanceAfter, Reason: m.reason, By: m.by })))],
  'food-cost': ['Stock', 'Recipe cost and margin', async (c) => {
    const cost = new Map((await Ingredient.find(c.scope).lean()).map((i) => [String(i._id), i.costPerUnit]));
    return (await MenuItem.find(c.scope).lean()).filter((m) => m.recipe?.length).map((m) => {
      const food = sum(m.recipe, (r) => r.qtyPerServing * (cost.get(String(r.ingredientId)) || 0));
      return { Item: m.name.en, Price: m.price, 'Food cost': food, Margin: r2(m.price - food), 'Food cost %': m.price ? r2((food / m.price) * 100) : 0 };
    });
  }],

  purchases: ['Stock', 'Purchases and supplier dues', async (c) => {
    const names = new Map((await Supplier.find(c.scope).lean()).map((s) => [String(s._id), s.name]));
    return (await c.find(Purchase).lean()).map((p) => ({ Time: time(p.createdAt), Supplier: names.get(String(p.supplierId)), Bill: p.billNo, Items: p.lines.map((l) => `${l.name} ${l.qty}${l.unit}`).join(', '), Amount: p.total, Paid: p.paid, Due: r2(p.total - p.paid) }));
  }],
  variance: ['Stock', 'Stock variance (from counts)', async (c, range) => (await Ingredient.find(c.scope).lean()).flatMap((i) => i.movements.filter((m) => m.reason === 'Stock count' && m.at >= range.$gte && m.at <= range.$lte).map((m) => ({ Time: time(m.at), Ingredient: i.name, 'System stock': r2(m.balanceAfter - m.delta), Counted: m.balanceAfter, Difference: r2(m.delta), Unit: i.unit, 'Value ₹': r2(m.delta * i.costPerUnit), By: m.by })))],

  customers: ['Customers', 'Top customers (all time)', async (c) => (await Customer.find(c.scope.restaurantId ? { restaurantId: c.scope.restaurantId } : {}).sort({ totalSpent: -1 }).lean()).map((x) => ({ Name: x.name, Phone: x.phone, Visits: x.visitCount, Spent: x.totalSpent, Points: x.points }))],
  feedback: ['Customers', 'Feedback', async (c) => (await c.find(Feedback).lean()).map((f) => ({ Time: time(f.createdAt), Guest: f.guestName, Rating: f.rating, Food: f.foodRating, Service: f.serviceRating, Comment: f.comment }))],
};
