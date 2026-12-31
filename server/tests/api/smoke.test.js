import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../../src/server.js';
import { withoutTenantScope } from '../../src/context/tenantContext.js';
import { Restaurant, Branch, User, Table, Category, MenuItem, Ingredient } from '../../src/models/index.js';

const t = {};
beforeAll(async () => {
  const uri = process.env.TEST_MONGO_URI;
  // This test erases the database, so it only runs against one on your own computer
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:\/]/.test(uri || '')) throw new Error('Smoke test needs a local TEST_MONGO_URI');
  if (mongoose.connection.readyState === 0) await mongoose.connect(uri);
  if (!/127\.0\.0\.1|localhost/.test(mongoose.connection.host)) throw new Error('Refusing to erase a remote database');
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes().catch(() => {})));
  await withoutTenantScope(async () => {
    const r = await Restaurant.create({ name: 'Smoke', slug: 'smoke', status: 'ACTIVE', planCode: 'ENTERPRISE', currentPeriodEnd: new Date(Date.now() + 864e5 * 30) });
    const b = await Branch.create({ restaurantId: r._id, name: 'Main', slug: 'main', code: 'SM' });
    await User.create({ restaurantId: r._id, branchId: b._id, name: 'Owner', email: 'owner@smoke.in', passwordHash: await bcrypt.hash('Str0ng-pass-1', 4), role: 'admin' });
    const tb = await Table.create({ restaurantId: r._id, branchId: b._id, name: 'T1', qrToken: 'smoke-qr-token-1234567890', seats: 4 });
    const c = await Category.create({ restaurantId: r._id, branchId: b._id, name: { en: 'Food' }, slug: 'food' });
    const ing = await Ingredient.create({ restaurantId: r._id, branchId: b._id, name: 'Paneer', unit: 'g', currentStock: 1000, costPerUnit: 0.3 });
    const dish = await MenuItem.create({ restaurantId: r._id, branchId: b._id, categoryId: c._id, name: { en: 'Tikka' }, price: 200, recipe: [{ ingredientId: ing._id, qtyPerServing: 100 }] });
    Object.assign(t, { r, b, tb, ing, dish });
  });
}, 60000);
afterAll(() => mongoose.disconnect());

const show = (name, res) => { if (res.status >= 400) console.log('FAIL', name, res.status, res.body.message); return res; };

describe('full journey', () => {
  it('guest orders, owner bills, reports and stock work', async () => {
    const failed = [];
    const run = async (name, req) => { const res = show(name, await req); if (res.status >= 400) failed.push(name); return res; };
    const login = await run('login', request(app).post('/api/v1/auth/login').send({ email: 'owner@smoke.in', password: 'Str0ng-pass-1' }));
    const staff = { Authorization: `Bearer ${login.body.data.token}` };
    const start = await run('scan', request(app).post('/api/v1/public/session/start').send({ branchSlug: 'main', qrToken: t.tb.qrToken, nickname: 'Ravi' }));
    const guest = { 'x-session-token': start.body.data?.sessionToken || start.body.data?.token };
    await run('cart', request(app).post('/api/v1/public/session/cart').set(guest).send({ menuItemId: String(t.dish._id), qty: 2 }));
    const order = await run('guest order', request(app).post('/api/v1/public/orders').set(guest).send({ idempotencyKey: 'smoke-key-000001' }));
    await run("confirm", request(app).patch(`/api/v1/orders/${order.body.data?.order?._id}/confirm`).set(staff).send({}));
    await run('ask bill', request(app).post('/api/v1/public/payments/pay-at-counter').set(guest).send({ method: 'UPI', tipAmount: 20 }));
    const desk = await run('bills', request(app).get('/api/v1/desk').set(staff));
    const bill = desk.body.data?.bills?.[0];
    await run('bill number', request(app).post(`/api/v1/desk/${bill?.sessionId}/number`).set(staff).send({ print: true }));
    await run('pay', request(app).post(`/api/v1/desk/${bill?.sessionId}/pay`).set(staff).send({ method: 'UPI', amount: bill?.due, tip: 20 }));
    await run('home', request(app).get('/api/v1/desk/home').set(staff));
    const list = await run('report list', request(app).get('/api/v1/reports/list').set(staff));
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    for (const rep of list.body.data?.reports || []) await run(`report ${rep.id}`, request(app).get(`/api/v1/reports/run/${rep.id}?from=${day}&to=${day}`).set(staff));
    const parcel = await run('parcel', request(app).post('/api/v1/desk/parcel').set(staff).send({}));
    await run('parcel order', request(app).post('/api/v1/orders').set(staff).send({ tableId: parcel.body.data?.table?._id, idempotencyKey: 'smoke-key-000002', items: [{ menuItemId: String(t.dish._id), qty: 1 }] }));
    await run('supplier', request(app).post('/api/v1/stock/suppliers').set(staff).send({ name: 'Dairy' }));
    await run('cash shift', request(app).post('/api/v1/shifts/open').set(staff).send({ amount: 500 }));
    await run('booking', request(app).get('/api/v1/extras/bookings').set(staff));
    await run('menu', request(app).get('/api/v1/menu-items').set(staff));
    await run('tables', request(app).get('/api/v1/tables').set(staff));
    const left = await withoutTenantScope(() => Ingredient.findById(t.ing._id));
    console.log('bill total', bill?.total, 'stock left', left.currentStock);
    expect(failed).toEqual([]);
    expect(left.currentStock).toBe(700);
  }, 60000);
});
