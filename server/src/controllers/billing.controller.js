import crypto from "node:crypto";
import Razorpay from "razorpay";
import PDFDocument from "pdfkit";
import { nanoid } from "nanoid";
import { env } from "../config/env.js";
import {
  Branch,
  Coupon,
  Feedback,
  Order,
  Payment,
  PlatformInvoice,
  PlatformPayment,
  Plan,
  Restaurant,
  Subscription,
  Table,
  TableSession,
} from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { withoutTenantScope } from "../context/tenantContext.js";
import { logSuperAction } from "../services/superAudit.service.js";
import { invalidateRestaurantStatusCache } from "../services/tenantStatusCache.service.js";
import {
  emitToBranch,
  emitToRestaurant,
  emitToSession,
  emitToSuper,
} from "../sockets/index.js";
import { buildPlatformInvoicePdfBuffer } from "../services/platformInvoicePdf.service.js";
import {
  getOrCreatePlatformSettings,
  runBillingLifecycleJob,
} from "../services/billingJob.service.js";

const getRazorpayClient = () => {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return null;
  return new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET,
  });
};

// ==========================================
// DINING TABLE BILL, COUPON, FEEDBACK & RAZORPAY HANDLERS
// ==========================================

export const getSessionBill = asyncHandler(async (req, res, next) => {
  const sessionId = req.session?._id || req.params?.sessionId;
  const session = await TableSession.findById(sessionId).lean();
  if (!session) {
    return next(new ApiError(404, "Table session not found."));
  }

  const [orders, payments, restaurant] = await Promise.all([
    Order.find({
      sessionId: session._id,
      status: { $nin: ["CANCELLED", "REJECTED"] },
    }).lean(),
    Payment.find({
      sessionId: session._id,
    }).lean(),
    Restaurant.findById(session.restaurantId).lean(),
  ]);

  const subtotal =
    Math.round(
      (orders.reduce((sum, o) => sum + Number(o.subtotal || 0), 0) +
        Number.EPSILON) *
        100,
    ) / 100;
  const tax =
    Math.round(
      (orders.reduce((sum, o) => sum + Number(o.tax || 0), 0) +
        Number.EPSILON) *
        100,
    ) / 100;
  const serviceCharge =
    Math.round(
      (orders.reduce((sum, o) => sum + Number(o.serviceCharge || 0), 0) +
        Number.EPSILON) *
        100,
    ) / 100;
  const orderTotal =
    Math.round(
      (orders.reduce((sum, o) => sum + Number(o.total || 0), 0) +
        Number.EPSILON) *
        100,
    ) / 100;

  const couponDiscount = Number(session.appliedCoupon?.discountAmount || 0);
  const loyaltyDiscount = Number(session.loyaltyDiscountAmount || 0);
  const discount =
    Math.round((couponDiscount + loyaltyDiscount + Number.EPSILON) * 100) / 100;
  const tipAmount = Number(session.tipAmount || 0);

  const grandTotal = Math.max(
    0,
    Math.round((orderTotal - discount + tipAmount + Number.EPSILON) * 100) /
      100,
  );

  const paidAmount =
    Math.round(
      (payments
        .filter((p) => p.status === "COMPLETED")
        .reduce((sum, p) => sum + Number(p.amount || 0), 0) +
        Number.EPSILON) *
        100,
    ) / 100;

  const balanceDue = Math.max(
    0,
    Math.round((grandTotal - paidAmount + Number.EPSILON) * 100) / 100,
  );

  res.status(200).json({
    success: true,
    data: {
      sessionId: session._id,
      status: session.status,
      currency: restaurant?.currency || "INR",
      orders,
      payments,
      breakdown: {
        subtotal,
        tax,
        serviceCharge,
        discount,
        appliedCoupon: session.appliedCoupon || null,
        tipAmount,
        grandTotal,
        paidAmount,
        balanceDue,
      },
    },
  });
});

export const applyCouponToBill = asyncHandler(async (req, res, next) => {
  const { code } = req.body;
  const targetSessionId = req.session?._id || req.body?.sessionId || req.params?.id || req.params?.sessionId;
  if (!targetSessionId) return next(new ApiError(400, 'sessionId is required.'));
  const session = await TableSession.findById(targetSessionId);
  if (!session || session.status !== "OPEN") {
    return next(new ApiError(404, "Active table session not found."));
  }

  const normalizedCode = String(code || "")
    .trim()
    .toUpperCase();
  if (!normalizedCode) {
    return next(new ApiError(400, "Coupon code is required."));
  }

  const coupon = await Coupon.findOne({
    branchId: session.branchId,
    code: normalizedCode,
    isActive: true,
  });
  if (!coupon) {
    return next(new ApiError(404, "Invalid or inactive coupon code."));
  }

  const now = new Date();
  if (coupon.validFrom && new Date(coupon.validFrom) > now) {
    return next(new ApiError(400, "Coupon is not active yet."));
  }
  if (coupon.validUntil && new Date(coupon.validUntil) < now) {
    return next(new ApiError(400, "Coupon has expired."));
  }
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    return next(new ApiError(400, "Coupon usage limit reached."));
  }

  const orders = await Order.find({
    sessionId: session._id,
    status: { $nin: ["CANCELLED", "REJECTED"] },
  }).lean();

  const subtotal = orders.reduce((sum, o) => sum + Number(o.subtotal || 0), 0);
  if (subtotal < Number(coupon.minOrderAmount || 0)) {
    return next(
      new ApiError(
        400,
        `Minimum order of ₹${coupon.minOrderAmount} required for ${coupon.code}.`,
      ),
    );
  }

  let discountAmount =
    coupon.discountType === "PERCENT"
      ? Math.round((subtotal * Number(coupon.discountValue || 0)) / 100)
      : Number(coupon.discountValue || 0);

  if (coupon.maxDiscountAmount != null && coupon.maxDiscountAmount > 0) {
    discountAmount = Math.min(discountAmount, Number(coupon.maxDiscountAmount));
  }
  discountAmount = Math.max(0, Math.min(discountAmount, subtotal));

  session.appliedCoupon = {
    couponId: coupon._id,
    code: coupon.code,
    discountAmount,
  };
  await session.save();

  emitToSession(session._id, "bill:updated", {
    sessionId: session._id,
    appliedCoupon: session.appliedCoupon,
  });
  emitToBranch(session.branchId, "bill:updated", {
    sessionId: session._id,
    appliedCoupon: session.appliedCoupon,
  });

  res.status(200).json({
    success: true,
    data: {
      appliedCoupon: session.appliedCoupon,
      discountAmount,
    },
  });
});

export const removeCouponFromBill = asyncHandler(async (req, res, next) => {
  const targetSessionId = req.session?._id || req.body?.sessionId || req.params?.id || req.params?.sessionId;
  if (!targetSessionId) return next(new ApiError(400, 'sessionId is required.'));
  const session = await TableSession.findById(targetSessionId);
  if (!session || session.status !== "OPEN") {
    return next(new ApiError(404, "Active table session not found."));
  }

  session.appliedCoupon = undefined;
  await session.save();

  emitToSession(session._id, "bill:updated", {
    sessionId: session._id,
    appliedCoupon: null,
  });
  emitToBranch(session.branchId, "bill:updated", {
    sessionId: session._id,
    appliedCoupon: null,
  });

  res.status(200).json({
    success: true,
    data: {
      message: "Coupon removed from bill.",
      appliedCoupon: null,
    },
  });
});

export const customerPayAtCounter = asyncHandler(async (req, res, next) => {
  const sessionId = req.session?._id || req.params?.id || req.params?.sessionId || req.body?.sessionId;
  const session = await TableSession.findById(sessionId);
  if (!session || session.status !== "OPEN") {
    return next(new ApiError(404, "Active table session not found."));
  }

  const orders = await Order.find({
    sessionId: session._id,
    status: { $nin: ["CANCELLED", "REJECTED"] },
  }).lean();

  const ordersTotal = orders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const discount =
    Number(session.appliedCoupon?.discountAmount || 0) +
    Number(session.loyaltyDiscountAmount || 0);
  // The tip is only a request until staff take the money
  const tipAmount = Math.min(10000, Math.max(0, Number(req.body?.tipAmount) || 0));
  const amount = Math.max(
    0,
    Math.round((ordersTotal - discount + tipAmount) * 100) / 100,
  );

  await Payment.deleteMany({ sessionId: session._id, status: "PENDING" });
  const payment = await Payment.create({
    restaurantId: session.restaurantId,
    branchId: session.branchId,
    sessionId: session._id,
    tableId: session.tableId,
    orderIds: orders.map((o) => o._id),
    amount,
    tipAmount,
    billPhone: /^\d{10}$/.test(req.body?.phone) ? req.body.phone : "",
    method: ["CASH", "UPI", "CARD"].includes(req.body?.method) ? req.body.method : "COUNTER",
    status: "PENDING",
    notes: "Customer requested counter / cashier payment",
  });

  if (session.tableId) {
    const table = await Table.findByIdAndUpdate(
      session.tableId,
      { status: "NEEDS_BILL" },
      { new: true },
    );
    if (table) {
      emitToBranch(session.branchId, "table:updated", { table });
    }
  }

  emitToBranch(session.branchId, "payment:requested", {
    sessionId: session._id,
    payment,
  });
  emitToSession(session._id, "bill:updated", {
    sessionId: session._id,
    paymentStatus: "PENDING_COUNTER",
    amount,
  });

  res.status(200).json({
    success: true,
    data: {
      message: "Counter payment request sent to cashier/waiter.",
      payment,
      amount,
    },
  });
});

export const createRazorpayOrder = asyncHandler(async (req, res, next) => {
  const sessionId = req.session?._id || req.params?.id || req.params?.sessionId || req.body?.sessionId;
  const session = await TableSession.findById(sessionId);
  if (!session || session.status !== "OPEN") {
    return next(new ApiError(404, "Active table session not found."));
  }

  const orders = await Order.find({
    sessionId: session._id,
    status: { $nin: ["CANCELLED", "REJECTED"] },
  }).lean();

  const ordersTotal = orders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const discount =
    Number(session.appliedCoupon?.discountAmount || 0) +
    Number(session.loyaltyDiscountAmount || 0);
  const tip = Number(req.body?.tipAmount ?? session.tipAmount ?? 0);
  const payableAmount = Math.max(
    1,
    Math.round((ordersTotal - discount + tip) * 100) / 100,
  );
  const amountPaise = Math.round(payableAmount * 100);

  const rzp = getRazorpayClient();
  if (!rzp) {
    return res.status(200).json({
      success: true,
      data: {
        mockMode: true,
        orderId: `order_dining_${nanoid(10)}`,
        amount: amountPaise,
        currency: "INR",
        sessionId: session._id,
      },
    });
  }

  const rzpOrder = await rzp.orders.create({
    amount: amountPaise,
    currency: "INR",
    receipt: `sess_${String(session._id).slice(-8)}_${Date.now()}`,
  });

  res.status(200).json({
    success: true,
    data: {
      orderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: env.RAZORPAY_KEY_ID,
      sessionId: session._id,
    },
  });
});

export const verifyRazorpayPayment = asyncHandler(async (req, res, next) => {
  const {
    sessionId: bodySessionId,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    tipAmount = 0,
  } = req.body;
  const sessionId = req.session?._id || bodySessionId;

  const session = await TableSession.findById(sessionId);
  if (!session) {
    return next(new ApiError(404, "Table session not found."));
  }

  if (!env.RAZORPAY_KEY_SECRET) {
    return next(new ApiError(503, "Online payment verification is not configured."));
  }
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return next(new ApiError(400, "Missing Razorpay payment verification fields."));
  }
  const expectedSig = crypto
    .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");
  if (expectedSig !== razorpay_signature) {
    return next(new ApiError(400, "Invalid Razorpay payment signature."));
  }

  const orders = await Order.find({
    sessionId: session._id,
    status: { $nin: ["CANCELLED", "REJECTED"] },
  });
  const ordersTotal = orders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const discount =
    Number(session.appliedCoupon?.discountAmount || 0) +
    Number(session.loyaltyDiscountAmount || 0);
  const amount = Math.max(0, Math.round((ordersTotal - discount) * 100) / 100);

  const payment = await Payment.create({
    restaurantId: session.restaurantId,
    branchId: session.branchId,
    sessionId: session._id,
    tableId: session.tableId,
    orderIds: orders.map((o) => o._id),
    amount,
    tipAmount: Number(tipAmount || 0),
    method: "RAZORPAY",
    status: "COMPLETED",
    razorpayOrderId: razorpay_order_id || "",
    razorpayPaymentId: razorpay_payment_id || `pay_mock_${nanoid(8)}`,
    razorpaySignature: razorpay_signature || "",
  });

  if (session.tableId) {
    const table = await Table.findById(session.tableId);
    if (table) {
      emitToBranch(session.branchId, "table:updated", { table });
    }
  }
  emitToSession(session._id, "payment:completed", { payment });

  res.status(200).json({
    success: true,
    data: { payment },
  });
});

export const downloadSessionInvoicePdf = asyncHandler(
  async (req, res, next) => {
    const targetSessionId = req.session?._id || req.params?.id || req.params?.sessionId;
    if (!targetSessionId) return next(new ApiError(401, 'Authentication required.'));
    const session = await TableSession.findById(targetSessionId).lean();
    if (!session) {
      return next(new ApiError(404, "Table session not found."));
    }

    const [orders, payments, branch, restaurant] = await Promise.all([
      Order.find({
        sessionId: session._id,
        status: { $nin: ["CANCELLED", "REJECTED"] },
      }).lean(),
      Payment.find({
        sessionId: session._id,
        status: "COMPLETED",
      }).lean(),
      Branch.findById(session.branchId).lean(),
      Restaurant.findById(session.restaurantId).lean(),
    ]);

    const pdfBuffer = await new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 48, size: "A4" });
      const chunks = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      doc
        .fontSize(18)
        .font("Helvetica-Bold")
        .text(restaurant?.name || "Restaurant Bill");
      if (branch?.name) {
        doc.fontSize(11).font("Helvetica").text(`Branch: ${branch.name}`);
      }
      doc.moveDown(0.5);
      doc.fontSize(10).text(`Session ID: ${session._id}`);
      doc.text(`Date: ${new Date().toLocaleString()}`);
      doc.moveDown();

      let subtotal = 0;
      let taxTotal = 0;
      let grandTotal = 0;

      for (const ord of orders) {
        subtotal += Number(ord.subtotal || 0);
        taxTotal += Number(ord.tax || 0);
        grandTotal += Number(ord.total || 0);

        doc.font("Helvetica-Bold").text(`Order #${ord.orderNo || ord._id}`);
        for (const item of ord.items || []) {
          doc
            .font("Helvetica")
            .text(
              `  • ${item.name} × ${item.qty} — ₹${Number(item.price || 0) * Number(item.qty || 0)}`,
            );
        }
        doc.moveDown(0.3);
      }

      const discount =
        Number(session.appliedCoupon?.discountAmount || 0) +
        Number(session.loyaltyDiscountAmount || 0);
      const paidAmount = payments.reduce(
        (sum, p) => sum + Number(p.amount || 0),
        0,
      );
      const finalTotal = Math.max(0, grandTotal - discount);

      doc.moveDown(0.5);
      doc.font("Helvetica").text(`Subtotal: ₹${subtotal}`);
      const cgst = Math.round(Number(taxTotal) * 50) / 100;
      doc.text(`CGST: ₹${cgst.toFixed(2)}`);
      doc.text(`SGST: ₹${(Number(taxTotal) - cgst).toFixed(2)}`);
      if (discount > 0) doc.text(`Discount: -₹${discount}`);
      doc.font("Helvetica-Bold").text(`Grand Total: ₹${finalTotal}`);
      if (paidAmount > 0) doc.font("Helvetica").text(`Paid: ₹${paidAmount}`);

      doc.moveDown(2);
      doc
        .fontSize(9)
        .fillColor("#555555")
        .text("Designed & Developed by HeryxStudio", { align: "center" });
      doc.end();
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="session-${session._id}-bill.pdf"`,
    );
    res.send(pdfBuffer);
  },
);

export const submitCustomerFeedback = asyncHandler(async (req, res, next) => {
  const sessionId = req.session?._id || req.params?.id || req.params?.sessionId || req.body?.sessionId;
  const session = await TableSession.findById(sessionId).lean();
  if (!session) {
    return next(new ApiError(404, "Table session not found."));
  }

  const rating = Number(req.body?.rating);
  if (!rating || rating < 1 || rating > 5) {
    return next(new ApiError(400, "Rating between 1 and 5 is required."));
  }

  const issueCategory = String(req.body?.issueCategory || "NONE").trim().toUpperCase();
  const orderCompleted = req.body?.orderCompleted !== false;

  const feedback = await Feedback.create({
    restaurantId: session.restaurantId,
    branchId: session.branchId,
    sessionId: session._id,
    tableId: session.tableId,
    guestName: String(
      req.body?.guestName || req.body?.customerName || "Guest",
    ).trim(),
    rating,
    foodRating:
      req.body?.foodRating != null ? Number(req.body.foodRating) : rating,
    serviceRating:
      req.body?.serviceRating != null ? Number(req.body.serviceRating) : rating,
    issueCategory,
    orderCompleted,
    comment: String(req.body?.comment || req.body?.comments || "").trim(),
  });

  emitToBranch(session.branchId, "feedback:new", { feedback });

  res.status(201).json({
    success: true,
    data: {
      message: "Thank you for your feedback! Your review has been shared with the hotel owner.",
      feedback,
    },
  });
});

// ==========================================
// SAAS SUBSCRIPTION & PLATFORM BILLING
// ==========================================

export const DEFAULT_SAAS_PLANS = [
  {
    name: "Starter Cafe",
    code: "STARTER",
    setupFee: 12000,
    priceMonthly: 499,
    priceYearly: 4990,
    currency: "INR",
    trialDays: 14,
    description: "One-time ₹12,000 website setup + ₹499/mo for cafes & small eateries (up to 15 tables).",
    allowedScreens: ["admin", "waiter", "kitchen", "cashier", "menu", "tables", "staff", "settings"],
    limits: {
      maxBranches: 1,
      maxTables: 15,
      maxStaff: 10,
      maxMenuItems: 150,
    },
    featureFlags: {
      ai: false,
      loyalty: false,
      inventory: false,
      whatsapp: false,
      analyticsPro: false,
      customDomain: false,
    },
  },
  {
    name: "Growth Restaurant",
    code: "GROWTH",
    setupFee: 12000,
    priceMonthly: 999,
    priceYearly: 9990,
    currency: "INR",
    trialDays: 14,
    description: "One-time ₹12,000 setup + ₹999/mo with Floor Map, Inventory, Loyalty, Coupons & Analytics.",
    allowedScreens: [
      "admin",
      "waiter",
      "kitchen",
      "cashier",
      "analytics",
      "floor",
      "menu",
      "inventory",
      "tables",
      "staff",
      "coupons",
      "customers",
      "feedback",
      "settings",
      "logs",
    ],
    limits: {
      maxBranches: 3,
      maxTables: 40,
      maxStaff: 30,
      maxMenuItems: 400,
    },
    featureFlags: {
      ai: false,
      loyalty: true,
      inventory: true,
      whatsapp: false,
      analyticsPro: true,
      customDomain: false,
    },
  },
  {
    name: "Pro Hospitality",
    code: "PRO",
    setupFee: 12000,
    priceMonthly: 1999,
    priceYearly: 19990,
    currency: "INR",
    trialDays: 14,
    description: "One-time ₹12,000 setup + ₹1,999/mo with AI Voice Ordering, Multi-Branch & Custom Domain.",
    allowedScreens: [
      "admin",
      "waiter",
      "kitchen",
      "cashier",
      "analytics",
      "floor",
      "menu",
      "inventory",
      "tables",
      "staff",
      "coupons",
      "customers",
      "feedback",
      "settings",
      "logs",
      "billing",
    ],
    limits: {
      maxBranches: 999,
      maxTables: 999,
      maxStaff: 999,
      maxMenuItems: 5000,
    },
    featureFlags: {
      ai: true,
      loyalty: true,
      inventory: true,
      whatsapp: true,
      analyticsPro: true,
      customDomain: true,
    },
  },
];

export const ensureDefaultPlansSeeded = async () => {
  await withoutTenantScope(async () => {
    const count = await Plan.countDocuments();
    if (count > 0) return;
    await Plan.insertMany(DEFAULT_SAAS_PLANS);
  });
};

export const resetDefaultPlans = asyncHandler(async (req, res) => {
  await withoutTenantScope(async () => {
    for (const p of DEFAULT_SAAS_PLANS) {
      await Plan.findOneAndUpdate({ code: p.code }, { $set: p }, { upsert: true, new: true });
    }
  });
  await logSuperAction(req, "PLANS_RESET_DEFAULTS", null, null, null, "Applied ₹12,000 setup + ₹499/₹999/₹1,999 plans");
  const plans = await withoutTenantScope(() => Plan.find().sort({ priceMonthly: 1 }).lean());
  res.status(200).json({ success: true, data: { plans } });
});

export const listPlans = asyncHandler(async (_req, res) => {
  await ensureDefaultPlansSeeded();
  const plans = await withoutTenantScope(async () =>
    Plan.find().sort({ priceMonthly: 1 }).lean(),
  );
  res.status(200).json({ success: true, data: { plans } });
});

export const createPlan = asyncHandler(async (req, res, next) => {
  const {
    name,
    code,
    setupFee = 12000,
    priceMonthly,
    priceYearly,
    description = "",
    trialDays = 14,
    allowedScreens,
    limits = {},
    featureFlags = {},
  } = req.body;
  if (!name || !code || priceMonthly === undefined) {
    return next(
      new ApiError(400, "name, code, and priceMonthly are required."),
    );
  }

  const plan = await withoutTenantScope(async () =>
    Plan.create({
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
      setupFee: Number(setupFee ?? 12000),
      priceMonthly: Number(priceMonthly),
      priceYearly: Number(priceYearly ?? Number(priceMonthly) * 10),
      description: String(description || "").trim(),
      trialDays: Number(trialDays),
      ...(Array.isArray(allowedScreens) ? { allowedScreens } : {}),
      limits,
      featureFlags,
    }),
  );

  await logSuperAction(
    req,
    "PLAN_CREATED",
    null,
    null,
    { code: plan.code, name: plan.name, setupFee: plan.setupFee, priceMonthly: plan.priceMonthly },
    "Created subscription plan",
  );
  res.status(201).json({ success: true, data: { plan } });
});

export const updatePlan = asyncHandler(async (req, res, next) => {
  const plan = await withoutTenantScope(async () =>
    Plan.findById(req.params.id),
  );
  if (!plan) return next(new ApiError(404, "Plan not found."));

  const before = {
    name: plan.name,
    setupFee: plan.setupFee,
    priceMonthly: plan.priceMonthly,
    limits: plan.limits,
    featureFlags: plan.featureFlags,
    allowedScreens: plan.allowedScreens,
  };
  for (const k of [
    "name",
    "setupFee",
    "priceMonthly",
    "priceYearly",
    "description",
    "trialDays",
    "allowedScreens",
    "limits",
    "featureFlags",
    "isActive",
  ]) {
    if (req.body[k] !== undefined) plan[k] = req.body[k];
  }
  await plan.save();
  await logSuperAction(
    req,
    "PLAN_UPDATED",
    null,
    before,
    plan.toObject(),
    "Updated subscription plan",
  );
  res.status(200).json({ success: true, data: { plan } });
});

export const assignRestaurantSubscription = asyncHandler(
  async (req, res, next) => {
    const {
      restaurantId,
      planCode,
      billingCycle = "MONTHLY",
      discountPercent = 0,
      prorationNote = "",
    } = req.body;
    if (!restaurantId || !planCode) {
      return next(new ApiError(400, "restaurantId and planCode are required."));
    }

    await withoutTenantScope(async () => {
      const rest = await Restaurant.findById(restaurantId);
      if (!rest) return next(new ApiError(404, "Restaurant not found."));

      const plan = await Plan.findOne({ code: String(planCode).toUpperCase() });
      const days = billingCycle === "YEARLY" ? 365 : 30;
      const now = new Date();
      const nextEnd = new Date(now.getTime() + days * 86400000);

      const sub = await Subscription.findOneAndUpdate(
        { restaurantId: rest._id },
        {
          $set: {
            planId: plan?._id || null,
            planCode: String(planCode).toUpperCase(),
            billingCycle,
            currentPeriodStart: now,
            currentPeriodEnd: nextEnd,
            status: "ACTIVE",
            discountPercent: Number(discountPercent || 0),
            prorationNote,
          },
        },
        { upsert: true, new: true },
      );

      rest.planId = plan?._id || null;
      rest.planCode = String(planCode).toUpperCase();
      rest.currentPeriodEnd = nextEnd;
      rest.status = "ACTIVE";
      rest.suspendedAt = null;
      rest.suspendedReason = "";
      if (plan?.limits) rest.limits = { ...rest.limits, ...plan.limits };
      if (plan?.featureFlags)
        rest.featureFlags = { ...rest.featureFlags, ...plan.featureFlags };
      await rest.save();

      invalidateRestaurantStatusCache(rest._id);
      emitToRestaurant(rest._id, "restaurant:status", {
        restaurantId: String(rest._id),
        status: "ACTIVE",
      });
      await logSuperAction(
        req,
        "SUBSCRIPTION_ASSIGNED",
        rest._id,
        null,
        { planCode: rest.planCode, billingCycle },
        prorationNote || "Assigned plan",
      );

      res
        .status(200)
        .json({ success: true, data: { subscription: sub, restaurant: rest } });
    });
  },
);

export const listAllInvoices = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = String(req.query.status).toUpperCase();
  if (req.query.restaurantId) filter.restaurantId = req.query.restaurantId;

  const invoices = await withoutTenantScope(async () =>
    PlatformInvoice.find(filter)
      .populate("restaurantId", "name slug status planCode")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
  );

  res.status(200).json({ success: true, data: { invoices } });
});

export const createManualInvoice = asyncHandler(async (req, res, next) => {
  const {
    restaurantId,
    description = "Subscription Renewal",
    amount,
    discount = 0,
    gstPercent = 18,
    dueInDays = 7,
  } = req.body;
  if (!restaurantId || !amount) {
    return next(new ApiError(400, "restaurantId and amount are required."));
  }

  const settings = await getOrCreatePlatformSettings();
  const subAmt = Number(amount);
  const discAmt = Number(discount || 0);
  const taxable = Math.max(0, subAmt - discAmt);
  const gstAmt = Math.round((taxable * Number(gstPercent)) / 100);
  const total = taxable + gstAmt;
  const now = new Date();
  const dueDate = new Date(now.getTime() + Number(dueInDays) * 86400000);

  const invoice = await withoutTenantScope(async () =>
    PlatformInvoice.create({
      invoiceNo: `${settings.invoicePrefix || "HS-2026"}-${nanoid(6).toUpperCase()}`,
      restaurantId,
      period: { from: now, to: dueDate },
      lineItems: [{ description, qty: 1, unitPrice: subAmt, amount: subAmt }],
      subtotal: subAmt,
      discount: discAmt,
      gst: gstAmt,
      total,
      status: "SENT",
      dueDate,
    }),
  );

  await logSuperAction(
    req,
    "INVOICE_CREATED",
    restaurantId,
    null,
    { invoiceNo: invoice.invoiceNo, total },
    description,
  );
  res.status(201).json({ success: true, data: { invoice } });
});

export const markInvoicePaidManual = asyncHandler(async (req, res, next) => {
  const { method = "UPI", reference = "", notes = "" } = req.body;

  await withoutTenantScope(async () => {
    const invoice = await PlatformInvoice.findById(req.params.id);
    if (!invoice) return next(new ApiError(404, "Invoice not found."));

    invoice.status = "PAID";
    invoice.paidAt = new Date();
    await invoice.save();

    await PlatformPayment.create({
      invoiceId: invoice._id,
      restaurantId: invoice.restaurantId,
      amount: invoice.total,
      method,
      reference,
      receivedBy: req.user?.email || "SUPERADMIN",
      notes,
    });

    const rest = await Restaurant.findById(invoice.restaurantId);
    if (rest) {
      const nextPeriod = new Date(Date.now() + 30 * 86400000);
      rest.status = "ACTIVE";
      rest.currentPeriodEnd = nextPeriod;
      rest.suspendedAt = null;
      rest.suspendedReason = "";
      await rest.save();

      invalidateRestaurantStatusCache(rest._id);
      emitToRestaurant(rest._id, "restaurant:status", {
        restaurantId: String(rest._id),
        status: "ACTIVE",
      });
      emitToSuper("restaurant:status", {
        restaurantId: String(rest._id),
        status: "ACTIVE",
      });
    }

    await logSuperAction(
      req,
      "INVOICE_MARKED_PAID",
      invoice.restaurantId,
      null,
      { invoiceNo: invoice.invoiceNo, method, reference },
      notes || "Marked paid manually",
    );
    res.status(200).json({ success: true, data: { invoice } });
  });
});

export const voidInvoice = asyncHandler(async (req, res, next) => {
  await withoutTenantScope(async () => {
    const invoice = await PlatformInvoice.findById(req.params.id);
    if (!invoice) return next(new ApiError(404, "Invoice not found."));

    invoice.status = "VOID";
    await invoice.save();
    await logSuperAction(
      req,
      "INVOICE_VOIDED",
      invoice.restaurantId,
      null,
      { invoiceNo: invoice.invoiceNo },
      req.body?.reason || "Voided invoice",
    );
    res.status(200).json({ success: true, data: { invoice } });
  });
});

export const downloadInvoicePdf = asyncHandler(async (req, res, next) => {
  await withoutTenantScope(async () => {
    const invoice = await PlatformInvoice.findById(req.params.id).lean();
    if (!invoice) return next(new ApiError(404, "Invoice not found."));

    const [restaurant, settings] = await Promise.all([
      Restaurant.findById(invoice.restaurantId).lean(),
      getOrCreatePlatformSettings(),
    ]);

    const pdfBuffer = await buildPlatformInvoicePdfBuffer({
      invoice,
      restaurant,
      settings,
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${invoice.invoiceNo}.pdf"`,
    );
    res.send(pdfBuffer);
  });
});

export const getRevenueOverview = asyncHandler(async (_req, res) => {
  await withoutTenantScope(async () => {
    const [activeSubs, invoices, restaurants] = await Promise.all([
      Subscription.find({ status: { $in: ["ACTIVE", "TRIAL", "PAST_DUE"] } })
        .populate("planId")
        .lean(),
      PlatformInvoice.find().lean(),
      Restaurant.find({ isDeleted: { $ne: true } }).lean(),
    ]);

    let mrr = 0;
    for (const s of activeSubs) {
      const monthly =
        s.billingCycle === "YEARLY"
          ? (s.planId?.priceYearly || 29990) / 12
          : s.planId?.priceMonthly || 2999;
      mrr += monthly;
    }
    mrr = Math.round(mrr);
    const arr = mrr * 12;

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const collectedThisMonth = invoices
      .filter(
        (i) =>
          i.status === "PAID" && i.paidAt && new Date(i.paidAt) >= monthStart,
      )
      .reduce((sum, i) => sum + Number(i.total || 0), 0);

    const overdueInvoices = invoices.filter((i) => i.status === "OVERDUE");
    const overdueAmount = overdueInvoices.reduce(
      (sum, i) => sum + Number(i.total || 0),
      0,
    );
    const outstanding = invoices
      .filter((i) => ["SENT", "OVERDUE"].includes(i.status))
      .reduce((sum, i) => sum + Number(i.total || 0), 0);

    const suspendedCount = restaurants.filter(
      (r) => r.status === "SUSPENDED",
    ).length;
    const churnRate =
      restaurants.length > 0
        ? Math.round((suspendedCount / restaurants.length) * 100)
        : 0;

    res.status(200).json({
      success: true,
      data: {
        mrr,
        arr,
        collectedThisMonth,
        outstanding,
        overdueAmount,
        overdueCount: overdueInvoices.length,
        churnRate,
        trialCount: restaurants.filter((r) => r.status === "TRIAL").length,
        activeCount: restaurants.filter((r) => r.status === "ACTIVE").length,
      },
    });
  });
});

export const getPlatformSettings = asyncHandler(async (_req, res) => {
  const settings = await getOrCreatePlatformSettings();
  res.status(200).json({ success: true, data: { settings } });
});

export const updatePlatformSettings = asyncHandler(async (req, res) => {
  const settings = await getOrCreatePlatformSettings();
  for (const k of [
    "companyName",
    "gstin",
    "address",
    "bankDetails",
    "upiId",
    "supportPhone",
    "supportEmail",
    "supportWhatsapp",
    "defaultGraceDays",
    "invoiceLeadDays",
    "invoicePrefix",
    "autoSuspendEnabled",
  ]) {
    if (req.body[k] !== undefined) settings[k] = req.body[k];
  }
  await settings.save();
  await logSuperAction(
    req,
    "PLATFORM_SETTINGS_UPDATED",
    null,
    null,
    settings.toObject(),
    "Updated platform billing settings",
  );
  res.status(200).json({ success: true, data: { settings } });
});

export const triggerBillingJobManual = asyncHandler(async (req, res) => {
  const summary = await runBillingLifecycleJob(req);
  res.status(200).json({ success: true, data: { summary } });
});

export const getHotelBillingSummary = asyncHandler(async (req, res) => {
  const restaurantId = req.user.restaurantId;
  await withoutTenantScope(async () => {
    const [restaurant, subscription, invoices] = await Promise.all([
      Restaurant.findById(restaurantId).lean(),
      Subscription.findOne({ restaurantId }).lean(),
      PlatformInvoice.find({ restaurantId }).sort({ createdAt: -1 }).lean(),
    ]);
    res.status(200).json({
      success: true,
      data: { restaurant, subscription, invoices },
    });
  });
});

export const createHotelRazorpayOrder = asyncHandler(async (req, res, next) => {
  const { invoiceId } = req.body;
  const restaurantId = req.user.restaurantId;

  await withoutTenantScope(async () => {
    const invoice = await PlatformInvoice.findOne({
      _id: invoiceId,
      restaurantId,
    });
    if (!invoice) return next(new ApiError(404, "Invoice not found."));

    const rzp = getRazorpayClient();
    const amountPaise = Math.round(Number(invoice.total) * 100);

    if (!rzp) {
      const mockOrderId = `order_mock_${nanoid(10)}`;
      invoice.razorpayOrderId = mockOrderId;
      await invoice.save();
      return res.status(200).json({
        success: true,
        data: {
          mockMode: true,
          razorpayOrderId: mockOrderId,
          amountPaise,
          currency: "INR",
          invoiceId: invoice._id,
        },
      });
    }

    const order = await rzp.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: invoice.invoiceNo,
    });

    invoice.razorpayOrderId = order.id;
    await invoice.save();

    res.status(200).json({
      success: true,
      data: {
        razorpayOrderId: order.id,
        amountPaise,
        currency: "INR",
        keyId: env.RAZORPAY_KEY_ID,
        invoiceId: invoice._id,
      },
    });
  });
});

export const verifyHotelRazorpayPayment = asyncHandler(
  async (req, res, next) => {
    const { invoiceId, razorpayOrderId, razorpayPaymentId, razorpaySignature } =
      req.body;

    await withoutTenantScope(async () => {
      const invoice = await PlatformInvoice.findById(invoiceId);
      if (!invoice) return next(new ApiError(404, "Invoice not found."));

      if (
        env.RAZORPAY_KEY_SECRET &&
        razorpaySignature &&
        !String(razorpayOrderId).startsWith("order_mock_")
      ) {
        const expected = crypto
          .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
          .update(`${razorpayOrderId}|${razorpayPaymentId}`)
          .digest("hex");
        if (expected !== razorpaySignature) {
          return next(new ApiError(400, "Invalid Razorpay signature."));
        }
      }

      if (invoice.status !== "PAID") {
        invoice.status = "PAID";
        invoice.paidAt = new Date();
        await invoice.save();

        await PlatformPayment.create({
          invoiceId: invoice._id,
          restaurantId: invoice.restaurantId,
          amount: invoice.total,
          method: "RAZORPAY",
          reference: razorpayPaymentId || `PAY_${nanoid(8)}`,
          receivedBy: req.user?.email || "HOTEL_ADMIN",
        });
      }

      const rest = await Restaurant.findById(invoice.restaurantId);
      if (rest) {
        rest.status = "ACTIVE";
        rest.currentPeriodEnd = new Date(Date.now() + 30 * 86400000);
        rest.suspendedAt = null;
        rest.suspendedReason = "";
        await rest.save();

        invalidateRestaurantStatusCache(rest._id);
        emitToRestaurant(rest._id, "restaurant:status", {
          restaurantId: String(rest._id),
          status: "ACTIVE",
        });
        emitToSuper("restaurant:status", {
          restaurantId: String(rest._id),
          status: "ACTIVE",
        });
      }

      res.status(200).json({
        success: true,
        data: { message: "Subscription payment verified & reactivated!" },
      });
    });
  },
);

export const handleRazorpayWebhook = asyncHandler(async (req, res, next) => {
  const sig = req.headers["x-razorpay-signature"];
  if (!env.RAZORPAY_WEBHOOK_SECRET || !req.rawBody || !sig) {
    return next(new ApiError(400, "Webhook signature verification failed."));
  }
  const expected = crypto
    .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
    .update(req.rawBody)
    .digest("hex");
  if (expected !== sig) {
    return next(new ApiError(400, "Invalid webhook signature"));
  }

  const rzpOrderId = req.body?.payload?.payment?.entity?.order_id;
  const rzpPaymentId = req.body?.payload?.payment?.entity?.id;

  if (rzpOrderId) {
    await withoutTenantScope(async () => {
      const inv = await PlatformInvoice.findOne({
        razorpayOrderId: rzpOrderId,
      });
      if (inv && inv.status !== "PAID") {
        inv.status = "PAID";
        inv.paidAt = new Date();
        await inv.save();

        await PlatformPayment.create({
          invoiceId: inv._id,
          restaurantId: inv.restaurantId,
          amount: inv.total,
          method: "RAZORPAY",
          reference: rzpPaymentId || rzpOrderId,
          receivedBy: "RAZORPAY_WEBHOOK",
        });

        const rest = await Restaurant.findById(inv.restaurantId);
        if (rest) {
          rest.status = "ACTIVE";
          rest.currentPeriodEnd = new Date(Date.now() + 30 * 86400000);
          rest.suspendedAt = null;
          rest.suspendedReason = "";
          await rest.save();
          invalidateRestaurantStatusCache(rest._id);
          emitToRestaurant(rest._id, "restaurant:status", {
            restaurantId: String(rest._id),
            status: "ACTIVE",
          });
        }
      }
    });
  }

  res.status(200).json({ received: true });
});
export const updateSessionTip = asyncHandler(async (req, res, next) => {
  const sessionId = req.session?._id || req.params?.id || req.params?.sessionId || req.body?.sessionId;
  const session = await TableSession.findById(sessionId);
  if (!session || session.status !== "OPEN") {
    return next(new ApiError(404, "Active table session not found."));
  }

  const rawTip = req.body?.tipAmount ?? req.body?.tip ?? 0;
  const tipAmount = Math.max(
    0,
    Math.round((Number(rawTip) + Number.EPSILON) * 100) / 100,
  );

  if (Number.isNaN(tipAmount)) {
    return next(new ApiError(400, "Invalid tip amount."));
  }

  session.tipAmount = tipAmount;
  await session.save();

  emitToSession(session._id, "bill:updated", {
    sessionId: session._id,
    tipAmount,
  });
  emitToBranch(session.branchId, "bill:updated", {
    sessionId: session._id,
    tipAmount,
  });

  res.status(200).json({
    success: true,
    data: {
      tipAmount,
      sessionId: session._id,
    },
  });
});
export const getThermalHtmlBill = asyncHandler(async (req, res, next) => {
  const sessionId =
    req.params?.sessionId || req.query?.sessionId || req.session?._id;
  const session = await TableSession.findById(sessionId)
    .populate("tableId", "name section")
    .lean();
  if (!session) {
    return next(new ApiError(404, "Table session not found."));
  }

  const [orders, payments, branch, restaurant] = await Promise.all([
    Order.find({
      sessionId: session._id,
      status: { $nin: ["CANCELLED", "REJECTED"] },
    }).lean(),
    Payment.find({ sessionId: session._id }).lean(),
    Branch.findById(session.branchId).lean(),
    Restaurant.findById(session.restaurantId).lean(),
  ]);

  const subtotal = orders.reduce((s, o) => s + Number(o.subtotal || 0), 0);
  const tax = orders.reduce((s, o) => s + Number(o.tax || 0), 0);
  const serviceCharge = orders.reduce(
    (s, o) => s + Number(o.serviceCharge || 0),
    0,
  );
  const discount =
    Number(session.appliedCoupon?.discountAmount || 0) +
    Number(session.loyaltyDiscountAmount || 0);
  const tip = Number(session.tipAmount || 0);
  const grandTotal = Math.max(
    0,
    subtotal + tax + serviceCharge - discount + tip,
  );
  const paidTotal = payments
    .filter((p) => p.status === "COMPLETED")
    .reduce((s, p) => s + Number(p.amount || 0), 0);

  const itemsHtml = orders
    .flatMap((o) => o.items || [])
    .map(
      (item) =>
        `<tr><td>${item.name} × ${item.qty}</td><td style="text-align:right">₹${Number(item.price || 0) * Number(item.qty || 0)}</td></tr>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt - ${restaurant?.name || "Aapka Waiter"}</title>
  <style>
    body { font-family: monospace; width: 80mm; margin: 0 auto; padding: 12px; color: #111; }
    h2, p { margin: 4px 0; text-align: center; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 12px; }
    td { padding: 3px 0; }
    .line { border-top: 1px dashed #333; margin: 8px 0; }
    .total { font-weight: bold; font-size: 14px; }
  </style>
</head>
<body>
  <h2>${restaurant?.name || "Aapka Waiter"}</h2>
  <p>${branch?.name || ""} ${session.tableId?.name ? `• Table ${session.tableId.name}` : ""}</p>
  <p style="font-size:11px">${new Date().toLocaleString()}</p>
  <div class="line"></div>
  <table>${itemsHtml}</table>
  <div class="line"></div>
  <table>
    <tr><td>Subtotal</td><td style="text-align:right">₹${subtotal}</td></tr>
    <tr><td>CGST</td><td style="text-align:right">₹${(Math.round(Number(tax) * 50) / 100).toFixed(2)}</td></tr>
    <tr><td>SGST</td><td style="text-align:right">₹${(Number(tax) - Math.round(Number(tax) * 50) / 100).toFixed(2)}</td></tr>
    ${serviceCharge > 0 ? `<tr><td>Service Charge</td><td style="text-align:right">₹${serviceCharge}</td></tr>` : ""}
    ${discount > 0 ? `<tr><td>Discount</td><td style="text-align:right">-₹${discount}</td></tr>` : ""}
    ${tip > 0 ? `<tr><td>Tip</td><td style="text-align:right">₹${tip}</td></tr>` : ""}
    <tr class="total"><td>Grand Total</td><td style="text-align:right">₹${grandTotal}</td></tr>
    ${paidTotal > 0 ? `<tr><td>Paid</td><td style="text-align:right">₹${paidTotal}</td></tr>` : ""}
  </table>
  <div class="line"></div>
  <p style="font-size:11px">${restaurant?.settings?.receiptFooter || "Thank you for dining with us!"}</p>
  <p style="font-size:10px;color:#666">Designed &amp; Developed by HeryxStudio</p>
  <script>window.onload = () => setTimeout(() => window.print(), 200);</script>
</body>
</html>`;

  res.status(200).setHeader("Content-Type", "text/html").send(html);
});

export const settleSessionBill = asyncHandler(async (req, res, next) => {
  const sessionId = req.params?.sessionId || req.body?.sessionId;
  const { method = "CASH", tipAmount = 0 } = req.body || {};

  const session = await TableSession.findById(sessionId);
  if (!session) {
    return next(new ApiError(404, "Table session not found."));
  }

  const orders = await Order.find({
    sessionId: session._id,
    status: { $nin: ["CANCELLED", "REJECTED"] },
  });

  const ordersTotal = orders.reduce((s, o) => s + Number(o.total || 0), 0);
  const discount =
    Number(session.appliedCoupon?.discountAmount || 0) +
    Number(session.loyaltyDiscountAmount || 0);
  const tip = Number(tipAmount || session.tipAmount || 0);
  const finalAmount = Math.max(
    0,
    Math.round((ordersTotal - discount + tip) * 100) / 100,
  );

  const payment = await Payment.create({
    restaurantId: session.restaurantId,
    branchId: session.branchId,
    sessionId: session._id,
    tableId: session.tableId,
    orderIds: orders.map((o) => o._id),
    amount: finalAmount,
    tipAmount: tip,
    method,
    status: "COMPLETED",
    paidAt: new Date(),
  });

  session.status = "CLOSED";
  session.closedAt = new Date();
  await session.save();

  if (session.tableId) {
    const table = await Table.findByIdAndUpdate(
      session.tableId,
      { status: "EMPTY", currentSessionId: null },
      { new: true },
    );
    if (table) {
      emitToBranch(session.branchId, "table:updated", { table });
    }
  }

  emitToSession(session._id, "session:closed", {
    sessionId: session._id,
    payment,
  });
  emitToBranch(session.branchId, "payment:completed", { payment });

  res.status(200).json({
    success: true,
    data: { session, payment },
  });
});

// ==========================================
// COUPON CRUD, CASHIER PAYMENTS & Z-REPORT
// ==========================================

export const listCoupons = asyncHandler(async (req, res) => {
  const branchId = req.user?.branchId;
  const filter = branchId ? { branchId } : {};
  const coupons = await Coupon.find(filter).sort({ createdAt: -1 }).lean();
  res.status(200).json({ success: true, data: { coupons } });
});

export const createCoupon = asyncHandler(async (req, res, next) => {
  const {
    code,
    discountType = 'PERCENT',
    discountValue,
    minOrderAmount = 0,
    maxDiscountAmount = null,
    usageLimit = null,
    validFrom = null,
    validUntil = null,
    branchId: bodyBranchId,
  } = req.body || {};

  const branchId = req.user?.role === 'superadmin' ? (bodyBranchId || req.user?.branchId) : req.user?.branchId;
  if (!code || discountValue === undefined || !branchId) {
    return next(new ApiError(400, 'code, discountValue, and branchId are required.'));
  }
  const numVal = Number(discountValue);
  if (!Number.isFinite(numVal) || numVal <= 0) {
    return next(new ApiError(400, 'discountValue must be a positive number.'));
  }
  if (discountType === 'PERCENT' && numVal > 100) {
    return next(new ApiError(400, 'Percentage discount cannot exceed 100%.'));
  }
  if (validFrom && validUntil && new Date(validFrom) > new Date(validUntil)) {
    return next(new ApiError(400, 'validFrom cannot be after validUntil.'));
  }

  const branch = await Branch.findById(branchId).lean();
  const coupon = await Coupon.create({
    restaurantId: branch?.restaurantId || req.user?.restaurantId,
    branchId,
    code: String(code).trim().toUpperCase(),
    discountType,
    discountValue: Number(discountValue),
    minOrderAmount: Number(minOrderAmount || 0),
    maxDiscountAmount: maxDiscountAmount != null ? Number(maxDiscountAmount) : null,
    usageLimit: usageLimit != null ? Number(usageLimit) : null,
    validFrom: validFrom ? new Date(validFrom) : null,
    validUntil: validUntil ? new Date(validUntil) : null,
    isActive: true,
  });

  res.status(201).json({ success: true, data: { coupon } });
});

export const updateCoupon = asyncHandler(async (req, res, next) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) {
    return next(new ApiError(404, 'Coupon not found.'));
  }

  const allowed = [
    'code',
    'discountType',
    'discountValue',
    'minOrderAmount',
    'maxDiscountAmount',
    'usageLimit',
    'validFrom',
    'validUntil',
    'isActive',
  ];
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) {
      coupon[key] = key === 'code' ? String(req.body[key]).trim().toUpperCase() : req.body[key];
    }
  }

  await coupon.save();
  res.status(200).json({ success: true, data: { coupon } });
});

export const deleteCoupon = asyncHandler(async (req, res, next) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id);
  if (!coupon) {
    return next(new ApiError(404, 'Coupon not found.'));
  }
  res.status(200).json({ success: true, data: { message: 'Coupon deleted.' } });
});

export const listPayments = asyncHandler(async (req, res) => {
  const branchId = req.query?.branchId || req.user?.branchId;
  const filter = branchId ? { branchId } : {};
  const payments = await Payment.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  res.status(200).json({ success: true, data: { payments } });
});

export const listOpenTablesWithBills = asyncHandler(async (req, res) => {
  const branchId = req.query?.branchId || req.user?.branchId;
  const sessionFilter = { status: 'OPEN', ...(branchId ? { branchId } : {}) };
  const openSessions = await TableSession.find(sessionFilter)
    .populate('tableId', 'name section status seats')
    .lean();

  const tablesWithBills = [];
  const openTablesCompat = [];

  for (const sess of openSessions) {
    const orders = await Order.find({
      sessionId: sess._id,
      status: { $nin: ['CANCELLED', 'REJECTED'] },
    }).lean();
    const payments = await Payment.find({ sessionId: sess._id }).lean();

    const items = [];
    for (const o of orders) {
      for (const it of o.items || []) {
        items.push({
          _id: it._id,
          itemId: it.menuItemId,
          orderId: o._id,
          orderNo: o.orderNo,
          name: it.name,
          qty: it.qty,
          price: it.price,
          variant: it.variant?.name || '',
          addedByGuest: it.addedByGuest || 'Guest',
          lineTotal: Math.round((Number(it.price || 0) * Number(it.qty || 1)) * 100) / 100,
        });
      }
    }

    const subtotal = Math.round(orders.reduce((s, o) => s + Number(o.subtotal || 0), 0) * 100) / 100;
    const tax = Math.round(orders.reduce((s, o) => s + Number(o.tax || 0), 0) * 100) / 100;
    const serviceCharge = Math.round(orders.reduce((s, o) => s + Number(o.serviceCharge || 0), 0) * 100) / 100;
    const orderTotal = Math.round(orders.reduce((s, o) => s + Number(o.total || 0), 0) * 100) / 100;
    const discount =
      Number(sess.appliedCoupon?.discountAmount || 0) +
      Number(sess.loyaltyDiscountAmount || 0);
    const tip = Number(sess.tipAmount || 0);
    const grandTotal = Math.max(0, Math.round((orderTotal + serviceCharge - discount + tip) * 100) / 100);
    const paidAmount = Math.round(
      payments.filter((p) => p.status === 'COMPLETED').reduce((s, p) => s + Number(p.amount || 0), 0) * 100
    ) / 100;
    const balanceDue = Math.max(0, Math.round((grandTotal - paidAmount) * 100) / 100);

    const billObj = {
      sessionId: sess._id,
      table: sess.tableId,
      guests: sess.guests || [],
      items,
      ordersCount: orders.length,
      subtotal,
      tax,
      serviceCharge,
      discount,
      coupon: sess.appliedCoupon || null,
      tip,
      grandTotal,
      paidAmount,
      balanceDue,
      isFullyPaid: grandTotal > 0 && balanceDue <= 0,
    };

    tablesWithBills.push({
      session: sess,
      table: sess.tableId,
      ordersCount: orders.length,
      subtotal,
      tax,
      discount,
      tip,
      grandTotal,
      paidAmount,
      balanceDue,
      bill: billObj,
    });

    openTablesCompat.push({
      sessionId: sess._id,
      table: sess.tableId,
      tableName: sess.tableId?.name || 'Table',
      ordersCount: orders.length,
      balanceDue,
      grandTotal,
      bill: billObj,
    });
  }

  res.status(200).json({
    success: true,
    data: { tables: tablesWithBills, openTables: openTablesCompat },
  });
});

export const recordCashierPayments = asyncHandler(async (req, res, next) => {
  const { sessionId, payments = [], closeSession: shouldClose = false } = req.body || {};
  const session = await TableSession.findById(sessionId);
  if (!session) {
    return next(new ApiError(404, 'Table session not found.'));
  }

  const createdPayments = [];
  for (const p of Array.isArray(payments) ? payments : [payments]) {
    if (!p || Number(p.amount || 0) <= 0) continue;
    const rec = await Payment.create({
      restaurantId: session.restaurantId,
      branchId: session.branchId,
      sessionId: session._id,
      tableId: session.tableId,
      amount: Number(p.amount),
      tipAmount: Number(p.tipAmount || 0),
      method: p.method || 'CASH',
      status: 'COMPLETED',
      transactionRef: p.transactionRef || p.reference || '',
      collectedBy: req.user?._id || null,
      paidAt: new Date(),
    });
    createdPayments.push(rec);
  }

  if (!createdPayments.length) {
    return next(new ApiError(400, 'At least one valid payment amount is required.'));
  }

  const [orders, allPayments] = await Promise.all([
    Order.find({ sessionId: session._id, status: { $nin: ['CANCELLED', 'REJECTED'] } }).lean(),
    Payment.find({ sessionId: session._id, status: 'COMPLETED' }).lean(),
  ]);

  const orderTotal = orders.reduce((s, o) => s + Number(o.total || 0), 0);
  const discount =
    Number(session.appliedCoupon?.discountAmount || 0) +
    Number(session.loyaltyDiscountAmount || 0);
  const tip = Number(session.tipAmount || 0);
  const grandTotal = Math.max(0, Math.round((orderTotal - discount + tip) * 100) / 100);
  const paidAmount = Math.round(allPayments.reduce((s, p) => s + Number(p.amount || 0), 0) * 100) / 100;
  const balanceDue = Math.max(0, Math.round((grandTotal - paidAmount) * 100) / 100);
  const settled = grandTotal > 0 && balanceDue <= 0;

  if (settled) {
    await Order.updateMany(
      { sessionId: session._id, status: { $nin: ['CANCELLED', 'REJECTED'] } },
      { $set: { status: 'PAID' } }
    );
    if (shouldClose) {
      session.status = 'CLOSED';
      session.closedAt = new Date();
      await session.save();
      if (session.tableId) {
        const table = await Table.findByIdAndUpdate(
          session.tableId,
          { status: 'EMPTY', currentSessionId: null },
          { new: true }
        );
        if (table) emitToBranch(session.branchId, 'table:updated', { table });
      }
      emitToSession(session._id, 'session:closed', { sessionId: session._id });
    }
    emitToBranch(session.branchId, 'bill:paid', { sessionId: session._id });
  }

  emitToBranch(session.branchId, 'payment:completed', {
    sessionId: session._id,
    payments: createdPayments,
  });

  const invoiceNo = settled ? `INV-${String(session._id).slice(-6).toUpperCase()}` : '';

  res.status(201).json({
    success: true,
    data: {
      settled,
      bill: {
        sessionId: session._id,
        grandTotal,
        paidAmount,
        balanceDue,
        invoiceNo,
      },
      payments: createdPayments,
      session,
    },
  });
});

export const refundOrVoidPayment = asyncHandler(async (req, res, next) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment) {
    return next(new ApiError(404, 'Payment record not found.'));
  }

  const action = String(req.body?.action || 'REFUND').toUpperCase();
  payment.status = action === 'VOID' ? 'VOIDED' : 'REFUNDED';
  payment.notes = req.body?.reason || `${payment.status} by ${req.user?.email || 'admin'}`;
  await payment.save();

  emitToBranch(payment.branchId, 'payment:updated', { payment });
  res.status(200).json({ success: true, data: { payment } });
});

export const getZReport = asyncHandler(async (req, res) => {
  const branchId = req.query?.branchId || req.user?.branchId;
  const dateStr = req.query?.date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const dayStart = new Date(`${dateStr}T00:00:00.000+05:30`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999+05:30`);

  const filter = {
    createdAt: { $gte: dayStart, $lte: dayEnd },
    ...(branchId ? { branchId } : {}),
  };

  const [orders, payments] = await Promise.all([
    Order.find({ ...filter, status: { $nin: ['CANCELLED', 'REJECTED'] } }).lean(),
    Payment.find({ ...filter, status: 'COMPLETED' }).lean(),
  ]);

  const grossSales = orders.reduce((s, o) => s + Number(o.subtotal || 0), 0);
  const taxCollected = orders.reduce((s, o) => s + Number(o.tax || 0), 0);
  const totalPayments = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalTips = payments.reduce((s, p) => s + Number(p.tipAmount || 0), 0);

  const byMethod = {};
  for (const p of payments) {
    const m = p.method || 'OTHER';
    byMethod[m] = (byMethod[m] || 0) + Number(p.amount || 0);
  }

  res.status(200).json({
    success: true,
    data: {
      date: dateStr,
      branchId: branchId || null,
      ordersCount: orders.length,
      grossSales,
      taxCollected,
      totalPayments,
      totalTips,
      byMethod,
    },
  });
});
