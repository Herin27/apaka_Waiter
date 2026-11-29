import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import bcrypt from "bcryptjs";
import { io as ClientIO } from "socket.io-client";
import { app, httpServer } from "../../src/server.js";
import { withoutTenantScope } from "../../src/context/tenantContext.js";
import {
  ActivityLog,
  Branch,
  Category,
  Coupon,
  Customer,
  Feedback,
  Ingredient,
  MenuItem,
  Order,
  Payment,
  Restaurant,
  Table,
  TableSession,
  User,
  WaiterCall,
} from "../../src/models/index.js";

let serverUrl;
let tenantA = {};
let tenantB = {};

const cleanupTestIds = async () => {
  await withoutTenantScope(async () => {
    const rIds = [tenantA.restA?._id, tenantB.restB?._id].filter(Boolean);
    if (!rIds.length) return;

    await Promise.all([
      ActivityLog.deleteMany({ restaurantId: { $in: rIds } }),
      Payment.deleteMany({ restaurantId: { $in: rIds } }),
      Feedback.deleteMany({ restaurantId: { $in: rIds } }),
      Order.deleteMany({ restaurantId: { $in: rIds } }),
      WaiterCall.deleteMany({ restaurantId: { $in: rIds } }),
      TableSession.deleteMany({ restaurantId: { $in: rIds } }),
      MenuItem.deleteMany({ restaurantId: { $in: rIds } }),
      Category.deleteMany({ restaurantId: { $in: rIds } }),
      Table.deleteMany({ restaurantId: { $in: rIds } }),
      Coupon.deleteMany({ restaurantId: { $in: rIds } }),
      Ingredient.deleteMany({ restaurantId: { $in: rIds } }),
      Customer.deleteMany({ restaurantId: { $in: rIds } }),
      User.deleteMany({ restaurantId: { $in: rIds } }),
      Branch.deleteMany({ restaurantId: { $in: rIds } }),
      Restaurant.deleteMany({ _id: { $in: rIds } }),
    ]);
  });
};

beforeAll(async () => {
  const uri = process.env.TEST_MONGO_URI || process.env.MONGO_URI;
  if (!uri) {
    throw new Error(
      "Set TEST_MONGO_URI or MONGO_URI in .env to run isolation tests.",
    );
  }

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri, {
      tls: true,
      serverSelectionTimeoutMS: 20000,
      family: 4,
    });
  }

  await new Promise((resolve) => {
    if (httpServer.listening) {
      const addr = httpServer.address();
      serverUrl = `http://127.0.0.1:${addr.port}`;
      return resolve();
    }
    httpServer.listen(0, () => {
      const port = httpServer.address().port;
      serverUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  const passwordHash = await bcrypt.hash("Test@1234", 6);
  const runTag = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  await withoutTenantScope(async () => {
    const restA = await Restaurant.create({
      name: `Hotel Alpha ${runTag}`,
      slug: `hotel-alpha-${runTag}`,
    });
    const branchA = await Branch.create({
      restaurantId: restA._id,
      name: `Alpha Main ${runTag}`,
      slug: `alpha-main-${runTag}`,
    });
    const adminA = await User.create({
      restaurantId: restA._id,
      branchId: branchA._id,
      name: "Admin A",
      email: `admin-a-${runTag}@alpha.com`,
      passwordHash,
      role: "admin",
    });
    const tableA = await Table.create({
      restaurantId: restA._id,
      branchId: branchA._id,
      name: "T1",
      qrToken: `qr_alpha_t1_${runTag}`,
    });
    const catA = await Category.create({
      restaurantId: restA._id,
      branchId: branchA._id,
      name: { en: `Alpha Mains ${runTag}` },
    });
    const itemA = await MenuItem.create({
      restaurantId: restA._id,
      branchId: branchA._id,
      categoryId: catA._id,
      name: { en: "Alpha Paneer" },
      price: 250,
    });

    const restB = await Restaurant.create({
      name: `Hotel Beta ${runTag}`,
      slug: `hotel-beta-${runTag}`,
    });
    const branchB = await Branch.create({
      restaurantId: restB._id,
      name: `Beta Main ${runTag}`,
      slug: `beta-main-${runTag}`,
    });
    const adminB = await User.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      name: "Admin B",
      email: `admin-b-${runTag}@beta.com`,
      passwordHash,
      role: "admin",
    });
    const tableB = await Table.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      name: "T1",
      qrToken: `qr_beta_t1_${runTag}`,
    });
    const catB = await Category.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      name: { en: `Beta Mains ${runTag}` },
    });
    const itemB = await MenuItem.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      categoryId: catB._id,
      name: { en: "Beta Curry" },
      price: 350,
    });
    const sessB = await TableSession.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      tableId: tableB._id,
      status: "OPEN",
      guests: [{ id: "g_b1", nickname: "Guest B" }],
    });
    const orderB = await Order.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      sessionId: sessB._id,
      tableId: tableB._id,
      orderNo: "B-101",
      status: "PLACED",
      items: [
        { menuItemId: itemB._id, name: "Beta Curry", price: 350, qty: 1 },
      ],
      subtotal: 350,
      tax: 18,
      total: 368,
      idempotencyKey: `idem_beta_1_${runTag}`,
    });
    const callB = await WaiterCall.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      tableId: tableB._id,
      sessionId: sessB._id,
      type: "WATER",
    });
    const couponB = await Coupon.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      code: `BETA20_${runTag.slice(-4).toUpperCase()}`,
      discountType: "PERCENT",
      discountValue: 20,
    });
    const ingB = await Ingredient.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      name: `Beta Saffron ${runTag}`,
      unit: "g",
      currentStock: 50,
    });
    const custB = await Customer.create({
      restaurantId: restB._id,
      name: "VIP Beta",
      phone: `+9199999${Math.floor(1000 + Math.random() * 8999)}`,
      points: 500,
    });
    const fbB = await Feedback.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      sessionId: sessB._id,
      tableId: tableB._id,
      rating: 5,
      comment: "Great Beta food!",
    });
    const payB = await Payment.create({
      restaurantId: restB._id,
      branchId: branchB._id,
      sessionId: sessB._id,
      tableId: tableB._id,
      orderIds: [orderB._id],
      amount: 368,
      method: "CASH",
    });

    tenantA = { restA, branchA, adminA, tableA, catA, itemA };
    tenantB = {
      restB,
      branchB,
      adminB,
      tableB,
      catB,
      itemB,
      sessB,
      orderB,
      callB,
      couponB,
      ingB,
      custB,
      fbB,
      payB,
    };
  });

  const [loginA, loginB] = await Promise.all([
    request(app)
      .post("/api/v1/auth/login")
      .send({ email: tenantA.adminA.email, password: "Test@1234" }),
    request(app)
      .post("/api/v1/auth/login")
      .send({ email: tenantB.adminB.email, password: "Test@1234" }),
  ]);

  if (loginA.status !== 200 || !loginA.body?.data?.token) {
    throw new Error(
      `Login A failed (${loginA.status}): ${JSON.stringify(loginA.body)}`,
    );
  }
  if (loginB.status !== 200 || !loginB.body?.data?.token) {
    throw new Error(
      `Login B failed (${loginB.status}): ${JSON.stringify(loginB.body)}`,
    );
  }

  tenantA.token = loginA.body.data.token;
  tenantB.token = loginB.body.data.token;
}, 30000);

afterAll(async () => {
  await cleanupTestIds();
  if (httpServer.listening) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await mongoose.disconnect();
}, 30000);

describe("Strict Multi-Tenant Data Isolation (Parts S1)", () => {
  it("blocks un-scoped queries on tenant models when AsyncLocalStorage has no tenant", async () => {
    await expect(Order.find({})).rejects.toThrow(/TenantIsolationError/);
    await expect(MenuItem.findOne({})).rejects.toThrow(/TenantIsolationError/);
  });

  it("(a) Admin A cannot read, update, or delete any Tenant B records across 15+ endpoints", async () => {
    const authA = { Authorization: `Bearer ${tenantA.token}` };

    const ordersRes = await request(app).get("/api/v1/orders").set(authA);
    expect(ordersRes.status).toBe(200);
    expect(ordersRes.body.data.orders).toHaveLength(0);

    const tablesRes = await request(app).get("/api/v1/tables").set(authA);
    expect(tablesRes.body.data.tables.map((t) => t._id)).not.toContain(
      String(tenantB.tableB._id),
    );

    const menuRes = await request(app).get("/api/v1/menu-items").set(authA);
    expect(menuRes.body.data.items.map((i) => i._id)).not.toContain(
      String(tenantB.itemB._id),
    );

    const catsRes = await request(app).get("/api/v1/categories").set(authA);
    expect(catsRes.body.data.categories.map((c) => c._id)).not.toContain(
      String(tenantB.catB._id),
    );

    const staffRes = await request(app).get("/api/v1/staff").set(authA);
    expect(staffRes.body.data.staff.map((s) => s.email)).not.toContain(
      tenantB.adminB.email,
    );

    const callsRes = await request(app).get("/api/v1/calls").set(authA);
    expect(callsRes.body.data.calls).toHaveLength(0);

    const couponsRes = await request(app).get("/api/v1/coupons").set(authA);
    expect(couponsRes.body.data.coupons).toHaveLength(0);

    const invRes = await request(app).get("/api/v1/inventory").set(authA);
    expect(invRes.body.data.ingredients).toHaveLength(0);

    const custRes = await request(app).get("/api/v1/customers").set(authA);
    expect(custRes.body.data.customers).toHaveLength(0);

    const fbRes = await request(app).get("/api/v1/feedback").set(authA);
    expect(fbRes.body.data.feedbacks).toHaveLength(0);

    const payRes = await request(app).get("/api/v1/payments").set(authA);
    expect(payRes.body.data.payments).toHaveLength(0);

    const confirmB = await request(app)
      .patch(`/api/v1/orders/${tenantB.orderB._id}/confirm`)
      .set(authA);
    expect(confirmB.status).toBe(404);

    const patchItemB = await request(app)
      .patch(`/api/v1/menu-items/${tenantB.itemB._id}`)
      .set(authA)
      .send({ price: 1 });
    expect(patchItemB.status).toBe(404);

    const delCatB = await request(app)
      .delete(`/api/v1/categories/${tenantB.catB._id}`)
      .set(authA);
    expect(delCatB.status).toBe(404);

    const patchTableB = await request(app)
      .patch(`/api/v1/tables/${tenantB.tableB._id}`)
      .set(authA)
      .send({ seats: 6 });
    expect(patchTableB.status).toBe(404);

    const ackCallB = await request(app)
      .patch(`/api/v1/calls/${tenantB.callB._id}/acknowledge`)
      .set(authA);
    expect(ackCallB.status).toBe(404);

    const refundPayB = await request(app)
      .post(`/api/v1/payments/${tenantB.payB._id}/refund`)
      .set(authA)
      .send({ reason: "Hacked refund" });
    expect(refundPayB.status).toBe(404);

    const billB = await request(app)
      .get(`/api/v1/sessions/${tenantB.sessB._id}/bill`)
      .set(authA);
    expect(billB.status).toBe(404);

    const delIngB = await request(app)
      .delete(`/api/v1/inventory/${tenantB.ingB._id}`)
      .set(authA);
    expect(delIngB.status).toBe(404);
  });

  it("(b) Tenant A QR token cannot open Tenant B menu", async () => {
    const crossQr = await request(app).get(
      `/api/v1/public/menu/${tenantB.branchB.slug}/${tenantA.tableA.qrToken}`,
    );
    expect(crossQr.status).toBe(401);
  });

  it("(c) Staff socket from Tenant A cannot join Tenant B branch or restaurant rooms", async () => {
    const socketA = ClientIO(serverUrl, {
      auth: { token: tenantA.token },
      transports: ["websocket", "polling"],
    });

    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Socket connect timeout")),
        5000,
      );
      socketA.on("connect", () => {
        clearTimeout(timer);
        resolve();
      });
      socketA.on("connect_error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    const branchJoinAck = await new Promise((resolve) => {
      socketA.emit("join:branch", String(tenantB.branchB._id), resolve);
    });
    expect(branchJoinAck.ok).toBe(false);

    const restJoinAck = await new Promise((resolve) => {
      socketA.emit("join:restaurant", String(tenantB.restB._id), resolve);
    });
    expect(restJoinAck.ok).toBe(false);

    socketA.disconnect();
  });

  it("(d) Customer session token from Tenant A cannot add Tenant B menu item or place order in Tenant B", async () => {
    const startA = await request(app)
      .post("/api/v1/public/session/start")
      .send({
        branchSlug: tenantA.branchA.slug,
        qrToken: tenantA.tableA.qrToken,
      });
    expect(startA.status).toBe(200);
    const sessionTokenA = startA.body.data.sessionToken;

    const addCrossItem = await request(app)
      .post("/api/v1/public/session/cart")
      .set("x-session-token", sessionTokenA)
      .send({ menuItemId: String(tenantB.itemB._id), qty: 1 });
    expect(addCrossItem.status).toBe(404);

    const viewOrderB = await request(app)
      .get(`/api/v1/public/orders/${tenantB.orderB._id}`)
      .set("x-session-token", sessionTokenA);
    expect(viewOrderB.status).toBe(404);
  });
});
