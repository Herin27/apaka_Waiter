import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { io as ClientIO } from 'socket.io-client';
import { app, httpServer } from '../../src/server.js';
import { withoutTenantScope } from '../../src/context/tenantContext.js';
import { clearAllRestaurantStatusCache } from '../../src/services/tenantStatusCache.service.js';
import { Branch, Category, MenuItem, Restaurant, Table, User } from '../../src/models/index.js';

let serverUrl;
let hotelA = {};
let hotelB = {};

beforeAll(async () => {
  const uri = process.env.TEST_MONGO_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('Set TEST_MONGO_URI or MONGO_URI');

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri, { tls: true, serverSelectionTimeoutMS: 20000, family: 4 });
  }

  await new Promise((resolve) => {
    if (httpServer.listening) {
      serverUrl = `http://127.0.0.1:${httpServer.address().port}`;
      return resolve();
    }
    httpServer.listen(0, () => {
      serverUrl = `http://127.0.0.1:${httpServer.address().port}`;
      resolve();
    });
  });

  clearAllRestaurantStatusCache();
  const tag = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const hash = await bcrypt.hash('Test@1234', 6);

  await withoutTenantScope(async () => {
    const restA = await Restaurant.create({ name: `Susp A ${tag}`, slug: `susp-a-${tag}`, status: 'ACTIVE' });
    const branchA = await Branch.create({ restaurantId: restA._id, name: `Br A ${tag}`, slug: `br-a-${tag}` });
    const adminA = await User.create({
      restaurantId: restA._id,
      branchId: branchA._id,
      name: 'Admin A',
      email: `adm-a-${tag}@test.com`,
      passwordHash: hash,
      role: 'admin',
    });
    const tableA = await Table.create({
      restaurantId: restA._id,
      branchId: branchA._id,
      name: 'T1',
      qrToken: `qr_susp_a_${tag}`,
    });
    const catA = await Category.create({
      restaurantId: restA._id,
      branchId: branchA._id,
      name: { en: `Cat A ${tag}` },
    });
    await MenuItem.create({
      restaurantId: restA._id,
      branchId: branchA._id,
      categoryId: catA._id,
      name: { en: 'Dish A' },
      price: 199,
    });

    const restB = await Restaurant.create({ name: `Active B ${tag}`, slug: `act-b-${tag}`, status: 'ACTIVE' });
    const branchB = await Branch.create({ restaurantId: restB._id, name: `Br B ${tag}`, slug: `br-b-${tag}` });
    const adminB = await User.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      name: 'Admin B',
      email: `adm-b-${tag}@test.com`,
      passwordHash: hash,
      role: 'admin',
    });

    hotelA = { restA, branchA, adminA, tableA };
    hotelB = { restB, branchB, adminB };
  });

  const [resA, resB] = await Promise.all([
    request(app).post('/api/v1/auth/login').send({ email: hotelA.adminA.email, password: 'Test@1234' }),
    request(app).post('/api/v1/auth/login').send({ email: hotelB.adminB.email, password: 'Test@1234' }),
  ]);
  hotelA.token = resA.body.data.token;
  hotelB.token = resB.body.data.token;
}, 30000);

afterAll(async () => {
  await withoutTenantScope(async () => {
    const ids = [hotelA.restA?._id, hotelB.restB?._id].filter(Boolean);
    if (ids.length) {
      await Promise.all([
        MenuItem.deleteMany({ restaurantId: { $in: ids } }),
        Category.deleteMany({ restaurantId: { $in: ids } }),
        Table.deleteMany({ restaurantId: { $in: ids } }),
        User.deleteMany({ restaurantId: { $in: ids } }),
        Branch.deleteMany({ restaurantId: { $in: ids } }),
        Restaurant.deleteMany({ _id: { $in: ids } }),
      ]);
    }
  });
  clearAllRestaurantStatusCache();
  await mongoose.disconnect();
}, 30000);

describe('Suspension Enforcement Everywhere (Part S4)', () => {
  it('blocks suspended hotel API & public QR, disconnects sockets, keeps other hotels unaffected, and restores on reactivation', async () => {
    // 1. Mark Hotel A SUSPENDED and invalidate cache
    await withoutTenantScope(async () => {
      await Restaurant.updateOne(
        { _id: hotelA.restA._id },
        { $set: { status: 'SUSPENDED', suspendedReason: 'Payment pending' } }
      );
    });
    clearAllRestaurantStatusCache();

    // 2. Hotel A staff API is blocked with TENANT_SUSPENDED
    const staffBlocked = await request(app)
      .get('/api/v1/orders')
      .set({ Authorization: `Bearer ${hotelA.token}` });
    expect(staffBlocked.body.code).toBe('TENANT_SUSPENDED');

    // 3. Hotel A customer QR menu is blocked neutrally
    const qrBlocked = await request(app).get(
      `/api/v1/public/menu/${hotelA.branchA.slug}/${hotelA.tableA.qrToken}`
    );
    expect(qrBlocked.status).toBe(403);
    expect(qrBlocked.body.code).toBe('TENANT_SUSPENDED');

    // 4. Socket connection for suspended Hotel A is rejected
    const sockErr = await new Promise((resolve) => {
      const s = ClientIO(serverUrl, {
        auth: { token: hotelA.token },
        transports: ['websocket', 'polling'],
      });
      s.on('connect_error', (err) => {
        s.disconnect();
        resolve(err.message);
      });
      s.on('connect', () => {
        s.disconnect();
        resolve('CONNECTED');
      });
    });
    expect(sockErr).toMatch(/TENANT_SUSPENDED/);

    // 5. Unrelated Hotel B remains unaffected
    const hotelBOk = await request(app)
      .get('/api/v1/orders')
      .set({ Authorization: `Bearer ${hotelB.token}` });
    expect(hotelBOk.status).toBe(200);

    // 6. Reactivate Hotel A -> access restored immediately
    await withoutTenantScope(async () => {
      await Restaurant.updateOne(
        { _id: hotelA.restA._id },
        { $set: { status: 'ACTIVE', suspendedReason: '' } }
      );
    });
    clearAllRestaurantStatusCache();

    const restoredRes = await request(app)
      .get('/api/v1/orders')
      .set({ Authorization: `Bearer ${hotelA.token}` });
    expect(restoredRes.status).toBe(200);
  });
});
