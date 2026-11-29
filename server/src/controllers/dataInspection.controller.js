import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import jwt from 'jsonwebtoken';
import { nanoid } from 'nanoid';
import { env } from '../config/env.js';
import {
  ActivityLog,
  Category,
  Coupon,
  Customer,
  DataAccessLog,
  ErrorLog,
  Feedback,
  Ingredient,
  MenuItem,
  Order,
  Payment,
  Restaurant,
  Table,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { runWithTenant, withoutTenantScope } from '../context/tenantContext.js';
import { logDataAccess, maskEmail, maskPhone } from '../services/dataInspection.service.js';
import { logSuperAction } from '../services/superAudit.service.js';

const EXPORT_DIR = path.join(os.tmpdir(), 'aapka-waiter-exports');
fs.mkdirSync(EXPORT_DIR, { recursive: true });
const exportLinks = new Map(); // token -> { filePath, expiresAt, restaurantId }

// GET /api/v1/super/restaurants/:id/data/overview
export const getHotelDataOverview = asyncHandler(async (req, res, next) => {
  const restaurantId = req.params.id;
  await logDataAccess({ req, restaurantId, section: 'overview' });

  await withoutTenantScope(async () => {
    const rest = await Restaurant.findById(restaurantId).lean();
    if (!rest) return next(new ApiError(404, 'Restaurant not found.'));

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      ordersToday,
      ordersThisMonth,
      paymentsThisMonth,
      activeTables,
      staffCount,
      menuItemsCount,
      lastOrder,
      lastActivity,
    ] = await Promise.all([
      Order.countDocuments({ restaurantId, createdAt: { $gte: todayStart } }),
      Order.countDocuments({ restaurantId, createdAt: { $gte: monthStart } }),
      Payment.find({ restaurantId, status: 'COMPLETED', paidAt: { $gte: monthStart } }).lean(),
      Table.countDocuments({ restaurantId, status: { $ne: 'EMPTY' } }),
      User.countDocuments({ restaurantId, isActive: true }),
      MenuItem.countDocuments({ restaurantId }),
      Order.findOne({ restaurantId }).sort({ createdAt: -1 }).select('createdAt').lean(),
      ActivityLog.findOne({ restaurantId, action: 'AUTH_LOGIN' }).sort({ createdAt: -1 }).select('createdAt').lean(),
    ]);

    const revenueThisMonth = paymentsThisMonth.reduce((s, p) => s + Number(p.amount || 0), 0);

    res.status(200).json({
      success: true,
      data: {
        overview: {
          ordersToday,
          ordersThisMonth,
          revenueThisMonth,
          activeTables,
          staffCount,
          menuItemsCount,
          lastOrderAt: lastOrder?.createdAt || null,
          lastLoginAt: lastActivity?.createdAt || null,
          estimatedStorageKb: Math.round((ordersThisMonth * 1.4 + menuItemsCount * 0.8) * 10) / 10,
        },
      },
    });
  });
});

// GET /api/v1/super/restaurants/:id/data/browse?section=orders|menu|categories|tables|staff|feedback|payments|coupons|inventory|activity|customers&page=1&limit=20&search=
export const browseHotelDataSection = asyncHandler(async (req, res, next) => {
  const restaurantId = req.params.id;
  const section = String(req.query.section || 'orders').toLowerCase();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const search = String(req.query.search || '').trim();

  await logDataAccess({ req, restaurantId, section: `browse:${section}` });

  const restExists = await withoutTenantScope(async () => Restaurant.exists({ _id: restaurantId }));
  if (!restExists) return next(new ApiError(404, 'Restaurant not found.'));

  const result = await runWithTenant(restaurantId, async () => {
    const skip = (page - 1) * limit;

    if (section === 'orders') {
      const q = search ? { orderNo: new RegExp(search, 'i') } : {};
      const [rows, total] = await Promise.all([
        Order.find(q).populate('tableId', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Order.countDocuments(q),
      ]);
      return { rows, total };
    }

    if (section === 'menu') {
      const q = search ? { 'name.en': new RegExp(search, 'i') } : {};
      const [rows, total] = await Promise.all([
        MenuItem.find(q).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        MenuItem.countDocuments(q),
      ]);
      return { rows, total };
    }

    if (section === 'categories') {
      const [rows, total] = await Promise.all([
        Category.find().sort({ sortOrder: 1 }).skip(skip).limit(limit).lean(),
        Category.countDocuments(),
      ]);
      return { rows, total };
    }

    if (section === 'tables') {
      const [rows, total] = await Promise.all([
        Table.find().sort({ name: 1 }).skip(skip).limit(limit).lean(),
        Table.countDocuments(),
      ]);
      return { rows, total };
    }

    if (section === 'staff') {
      const [rows, total] = await Promise.all([
        User.find({ restaurantId })
          .select('-passwordHash -twoFactorSecret -twoFactorTempSecret -twoFactorBackupCodes')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        User.countDocuments({ restaurantId }),
      ]);
      return { rows, total };
    }

    if (section === 'feedback') {
      const [rows, total] = await Promise.all([
        Feedback.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Feedback.countDocuments(),
      ]);
      return { rows, total };
    }

    if (section === 'payments') {
      const [rows, total] = await Promise.all([
        Payment.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Payment.countDocuments(),
      ]);
      return { rows, total };
    }

    if (section === 'coupons') {
      const [rows, total] = await Promise.all([
        Coupon.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Coupon.countDocuments(),
      ]);
      return { rows, total };
    }

    if (section === 'inventory') {
      const [rows, total] = await Promise.all([
        Ingredient.find().sort({ name: 1 }).skip(skip).limit(limit).lean(),
        Ingredient.countDocuments(),
      ]);
      return { rows, total };
    }

    if (section === 'activity') {
      const [rows, total] = await Promise.all([
        ActivityLog.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        ActivityLog.countDocuments(),
      ]);
      return { rows, total };
    }

    // Default: customers with PII masked by default
    const rawCustomers = await Customer.find().sort({ updatedAt: -1 }).skip(skip).limit(limit).lean();
    const total = await Customer.countDocuments();
    const maskedRows = rawCustomers.map((c) => ({
      ...c,
      phone: maskPhone(c.phone),
      email: maskEmail(c.email),
      _masked: true,
    }));
    return { rows: maskedRows, total };
  });

  res.status(200).json({
    success: true,
    data: {
      section,
      rows: result.rows,
      pagination: {
        page,
        limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / limit)),
      },
    },
  });
});

// POST /api/v1/super/restaurants/:id/data/reveal-pii (OWNER/FINANCE only; SUPPORT cannot reveal)
export const revealHotelCustomerPii = asyncHandler(async (req, res, next) => {
  const restaurantId = req.params.id;
  const { reason } = req.body;

  const effectiveRole = req.user?.superRole || 'OWNER';
  if (effectiveRole === 'SUPPORT') {
    return next(new ApiError(403, 'SUPPORT role is not permitted to reveal unmasked customer PII.'));
  }

  if (!String(reason || '').trim()) {
    return next(new ApiError(400, 'A typed reason is required to reveal customer contact details.'));
  }

  await logDataAccess({
    req,
    restaurantId,
    section: 'customers:pii',
    mode: 'REVEAL_PII',
    reason: String(reason).trim(),
  });

  const customers = await runWithTenant(restaurantId, async () =>
    Customer.find().sort({ updatedAt: -1 }).limit(50).lean()
  );

  res.status(200).json({
    success: true,
    data: { customers },
  });
});

// GET /api/v1/super/restaurants/:id/data/analytics
export const getHotelDataAnalytics = asyncHandler(async (req, res) => {
  const restaurantId = req.params.id;
  await logDataAccess({ req, restaurantId, section: 'analytics' });

  const stats = await runWithTenant(restaurantId, async () => {
    const [orderAgg, paymentAgg, topItemsAgg] = await Promise.all([
      Order.aggregate([
        { $match: { status: { $nin: ['CANCELLED', 'REJECTED'] } } },
        { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$total' } } },
      ]),
      Payment.aggregate([
        { $match: { status: 'COMPLETED' } },
        { $group: { _id: '$method', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: { status: { $nin: ['CANCELLED', 'REJECTED'] } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.name',
            qty: { $sum: '$items.qty' },
            revenue: { $sum: { $multiply: ['$items.price', '$items.qty'] } },
          },
        },
        { $sort: { qty: -1 } },
        { $limit: 5 },
      ]),
    ]);
    return { byStatus: orderAgg, byPaymentMethod: paymentAgg, topItems: topItemsAgg };
  });

  res.status(200).json({ success: true, data: { analytics: stats } });
});

// GET /api/v1/super/restaurants/:id/data/diagnostics (last 24h errors, failed payments, socket issues)
export const getHotelDiagnostics = asyncHandler(async (req, res) => {
  const restaurantId = req.params.id;
  await logDataAccess({ req, restaurantId, section: 'diagnostics' });

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [recentErrors, failedPayments] = await withoutTenantScope(async () =>
    Promise.all([
      ErrorLog.find({ restaurantId, createdAt: { $gte: since24h } })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Payment.find({ restaurantId, status: 'FAILED', createdAt: { $gte: since24h } })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
    ])
  );

  res.status(200).json({
    success: true,
    data: { recentErrors, failedPayments },
  });
});

// POST /api/v1/super/restaurants/:id/impersonate (OWNER & SUPPORT only; strictly READ-ONLY)
export const issueSupportImpersonationToken = asyncHandler(async (req, res, next) => {
  const restaurantId = req.params.id;
  const effectiveRole = req.user?.superRole || 'OWNER';

  if (!['OWNER', 'SUPPORT'].includes(effectiveRole)) {
    return next(new ApiError(403, 'Only OWNER or SUPPORT roles can start support view mode.'));
  }

  const reason = String(req.body?.reason || '').trim();
  if (!reason) {
    return next(new ApiError(400, 'A reason is required to enter read-only support view.'));
  }

  const minutes = Math.min(30, Math.max(1, Number(req.body?.minutes || 15)));

  const rest = await withoutTenantScope(async () => Restaurant.findById(restaurantId).lean());
  if (!rest) return next(new ApiError(404, 'Restaurant not found.'));

  const token = jwt.sign(
    {
      type: 'SUPPORT_IMPERSONATION',
      readOnly: true,
      restaurantId: String(restaurantId),
      impersonatedBy: {
        id: String(req.user._id),
        email: req.user.email,
        superRole: effectiveRole,
      },
      superRole: effectiveRole,
      reason,
    },
    env.SUPER_JWT_SECRET,
    { expiresIn: `${minutes}m` }
  );

  await logDataAccess({
    req,
    restaurantId,
    section: 'impersonate',
    mode: 'IMPERSONATE',
    reason,
  });

  await logSuperAction(
    req,
    'SUPPORT_IMPERSONATE_ISSUED',
    restaurantId,
    null,
    { minutes, readOnly: true },
    reason
  );

  res.status(200).json({
    success: true,
    data: {
      impersonationToken: token,
      readOnly: true,
      expiresInMinutes: minutes,
      restaurant: { id: rest._id, name: rest.name, slug: rest.slug },
    },
  });
});

// POST /api/v1/super/restaurants/:id/export (OWNER only; builds compressed export with 24h signed link)
export const exportHotelDataArchive = asyncHandler(async (req, res, next) => {
  const restaurantId = req.params.id;

  await logDataAccess({
    req,
    restaurantId,
    section: 'export',
    mode: 'EXPORT',
    reason: req.body?.reason || 'Data export requested',
  });

  const bundle = await runWithTenant(restaurantId, async () => {
    const [menu, orders, customers, payments] = await Promise.all([
      MenuItem.find().lean(),
      Order.find().limit(1000).lean(),
      Customer.find().lean(),
      Payment.find().limit(1000).lean(),
    ]);
    return { exportedAt: new Date().toISOString(), restaurantId, menu, orders, customers, payments };
  });

  const exportId = `exp_${nanoid(12)}`;
  const filePath = path.join(EXPORT_DIR, `${exportId}.json.gz`);
  const jsonStream = fs.createWriteStream(filePath);
  jsonStream.write(JSON.stringify(bundle, null, 2));
  jsonStream.end();

  exportLinks.set(exportId, {
    filePath,
    restaurantId: String(restaurantId),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  });

  await logSuperAction(req, 'RESTAURANT_DATA_EXPORTED', restaurantId, null, { exportId }, 'Exported tenant data archive');

  res.status(200).json({
    success: true,
    data: {
      exportId,
      expiresInHours: 24,
      downloadUrl: `/api/v1/super/exports/${exportId}/download`,
    },
  });
});

export const downloadExportArchive = asyncHandler(async (req, res, next) => {
  const entry = exportLinks.get(req.params.exportId);
  if (!entry || Date.now() > entry.expiresAt || !fs.existsSync(entry.filePath)) {
    return next(new ApiError(404, 'Export link expired or not found.'));
  }

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="hotel-export-${entry.restaurantId}.json"`);
  await pipeline(fs.createReadStream(entry.filePath), createGzip(), res);
});

// HOTEL ADMIN TRANSPARENCY: GET /api/v1/admin/access-logs
export const getHotelPlatformAccessLogs = asyncHandler(async (req, res) => {
  const restaurantId = req.user.restaurantId;
  const logs = await withoutTenantScope(async () =>
    DataAccessLog.find({ restaurantId })
      .select('actorEmail superRole section mode reason accessedAt')
      .sort({ accessedAt: -1 })
      .limit(100)
      .lean()
  );

  res.status(200).json({ success: true, data: { logs } });
});
