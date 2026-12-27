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
      id: x._id, name: x.name, status: x.status, plan: x.planCode, phone: x.ownerContact?.phone || '', dueDate,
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
