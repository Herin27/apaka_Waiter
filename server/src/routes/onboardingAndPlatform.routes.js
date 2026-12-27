import { PlatformInvoice } from '../models/PlatformInvoice.js';
import { ApiError } from '../utils/ApiError.js';
import { Restaurant, Order } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Lead } from '../models/Lead.js';
import { SupportTicket } from '../models/SupportTicket.js';
import { Router } from 'express';
import {
  listMenuTemplates,
  updateMenuTemplate,
  getOnboardingStatus,
  updateHotelBranding,
  bulkCreateOnboardingTables,
  importOnboardingMenuTemplate,
  verifyHotelCustomDomain,
  createAnnouncement,
  listSuperAnnouncements,
  toggleOrDeleteAnnouncement,
  sendManualTrialReminder,
  listActiveAnnouncementsForHotel,
  createSupportTicket,
  listSuperSupportTickets,
  replyOrUpdateSupportTicket,
  getSuperOverviewMetrics,
} from '../controllers/onboardingAndPlatform.controller.js';
import { protectSuper, requireSuperRole } from '../middleware/superAuth.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

// Super Overview & Platform Ops
router.get('/super/overview', protectSuper, requireSuperRole('OWNER', 'FINANCE', 'SUPPORT'), getSuperOverviewMetrics);
router.get('/super/menu-templates', protectSuper, requireSuperRole('OWNER', 'FINANCE', 'SUPPORT'), listMenuTemplates);
router.patch('/super/menu-templates/:id', protectSuper, requireSuperRole('OWNER'), updateMenuTemplate);
router.post('/super/restaurants/:id/verify-domain', protectSuper, requireSuperRole('OWNER'), verifyHotelCustomDomain);

router.get('/super/announcements', protectSuper, requireSuperRole('OWNER', 'SUPPORT', 'FINANCE'), listSuperAnnouncements);
router.post('/super/announcements', protectSuper, requireSuperRole('OWNER'), createAnnouncement);
router.patch('/super/announcements/:id/toggle', protectSuper, requireSuperRole('OWNER'), toggleOrDeleteAnnouncement);
router.delete('/super/announcements/:id', protectSuper, requireSuperRole('OWNER'), toggleOrDeleteAnnouncement);
router.post('/super/restaurants/:id/send-trial-reminder', protectSuper, requireSuperRole('OWNER', 'FINANCE'), sendManualTrialReminder);
router.get('/super/support-tickets', protectSuper, requireSuperRole('OWNER', 'SUPPORT', 'FINANCE'), listSuperSupportTickets);
router.patch('/super/support-tickets/:id', protectSuper, requireSuperRole('OWNER', 'SUPPORT', 'FINANCE'), replyOrUpdateSupportTicket);

// Hotel Admin Onboarding & Branding
router.get('/admin/onboarding/status', protect, authorize('admin', 'superadmin'), getOnboardingStatus);
router.patch('/admin/onboarding/branding', protect, authorize('admin', 'superadmin'), updateHotelBranding);
router.post('/admin/onboarding/tables/bulk', protect, authorize('admin', 'superadmin'), bulkCreateOnboardingTables);
router.post('/admin/onboarding/menu/import-template', protect, authorize('admin', 'superadmin'), importOnboardingMenuTemplate);

// Hotel Announcements & Support Tickets (available even when suspended)
router.get('/announcements/active', protect, listActiveAnnouncementsForHotel);
router.get('/support/tickets', protect, authorize('admin', 'superadmin'), asyncHandler(async (req, res) => {
  const tickets = req.user.restaurantId ? await SupportTicket.find({ restaurantId: req.user.restaurantId }).sort({ createdAt: -1 }).limit(30).lean() : [];
  res.json({ success: true, data: { tickets: tickets.map((t) => ({ ...t, replies: t.replies.filter((x) => !x.isInternal) })) } });
}));
router.get('/super/domains', protectSuper, requireSuperRole('OWNER', 'SUPPORT'), asyncHandler(async (_req, res) => {
  const list = await Restaurant.find({ isDeleted: { $ne: true } }).sort({ name: 1 }).lean();
  res.json({ success: true, data: {
    target: process.env.PLATFORM_CNAME_TARGET || 'cname.heryxstudio.in',
    hotels: list.map((x) => ({ id: x._id, name: x.name, domain: x.customDomain || '', verified: Boolean(x.customDomainVerified) })),
  } });
}));
router.patch('/super/domains/:id', protectSuper, requireSuperRole('OWNER'), asyncHandler(async (req, res) => {
  const domain = String(req.body.domain || '').trim().toLowerCase();
  if (domain && !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) throw new ApiError(400, 'Type only the domain, like menu.hotelname.com');
  if (domain && (await Restaurant.exists({ customDomain: domain, _id: { $ne: req.params.id } }))) throw new ApiError(409, 'Another hotel already uses this domain.');
  const done = await Restaurant.findByIdAndUpdate(req.params.id, { customDomain: domain, customDomainVerified: false });
  if (!done) throw new ApiError(404, 'Hotel not found.');
  res.json({ success: true });
}));
router.get('/super/earnings', protectSuper, requireSuperRole('OWNER', 'FINANCE'), asyncHandler(async (_req, res) => {
  const month = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7);
  const [year, current] = month(new Date()).split('-').map(Number);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(year, current - 12 + i, 1));
    return { key: d.toISOString().slice(0, 7), label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }), income: 0, added: 0, lost: 0 };
  });
  const byKey = new Map(months.map((m) => [m.key, m]));
  const [invoices, hotels] = await Promise.all([
    PlatformInvoice.find({ status: 'PAID', paidAt: { $ne: null } }).select('total paidAt').lean(),
    Restaurant.find().select('status createdAt suspendedAt deletedAt').lean(),
  ]);
  for (const inv of invoices) {
    const m = byKey.get(month(inv.paidAt));
    if (m) m.income = Math.round((m.income + inv.total) * 100) / 100;
  }
  for (const h of hotels) {
    const added = byKey.get(month(h.createdAt));
    if (added) added.added += 1;
    const lostAt = h.deletedAt || (h.status === 'CANCELLED' ? h.suspendedAt : null);
    const lost = lostAt && byKey.get(month(lostAt));
    if (lost) lost.lost += 1;
  }
  res.json({ success: true, data: { months } });
}));
router.get('/super/health', protectSuper, requireSuperRole('OWNER', 'FINANCE', 'SUPPORT'), asyncHandler(async (_req, res) => {
  const start = new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}T00:00:00.000+05:30`);
  const [restaurants, orders, tickets] = await Promise.all([
    Restaurant.find({ isDeleted: { $ne: true } }).sort({ name: 1 }).lean(),
    Order.aggregate([
      { $match: { status: { $nin: ['CANCELLED', 'REJECTED'] } } },
      { $group: { _id: '$restaurantId', lastOrder: { $max: '$createdAt' }, today: { $sum: { $cond: [{ $gte: ['$createdAt', start] }, 1, 0] } } } },
    ]),
    SupportTicket.aggregate([{ $match: { status: { $ne: 'RESOLVED' } } }, { $group: { _id: '$restaurantId', count: { $sum: 1 } } }]),
  ]);
  const byOrder = new Map(orders.map((o) => [String(o._id), o]));
  const byTicket = new Map(tickets.map((t) => [String(t._id), t.count]));
  const hotels = restaurants.map((x) => {
    const dueDate = x.status === 'TRIAL' ? x.trialEndsAt : x.currentPeriodEnd || x.trialEndsAt;
    const o = byOrder.get(String(x._id));
    return {
      id: x._id, name: x.name, status: x.status, plan: x.planCode, phone: x.ownerContact?.phone || '', owner: x.ownerContact?.name || '', email: x.ownerContact?.email || '', city: x.city || '', dueDate,
      daysLeft: dueDate ? Math.ceil((new Date(dueDate) - Date.now()) / 86400000) : null,
      lastOrder: o?.lastOrder || null, ordersToday: o?.today || 0, openTickets: byTicket.get(String(x._id)) || 0,
    };
  });
  res.json({ success: true, data: { hotels } });
}));
router.get('/super/leads', protectSuper, requireSuperRole('OWNER', 'SUPPORT'), asyncHandler(async (_req, res) => {
  res.json({ success: true, data: { leads: await Lead.find().sort({ createdAt: -1 }).limit(100).lean() } });
}));
router.patch('/super/leads/:id', protectSuper, requireSuperRole('OWNER', 'SUPPORT'), asyncHandler(async (req, res) => {
  await Lead.findByIdAndUpdate(req.params.id, { status: req.body.status }, { runValidators: true });
  res.json({ success: true });
}));
router.post('/support/tickets', protect, createSupportTicket);

export default router;
