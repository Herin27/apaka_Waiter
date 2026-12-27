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
router.get('/super/leads', protectSuper, requireSuperRole('OWNER', 'SUPPORT'), asyncHandler(async (_req, res) => {
  res.json({ success: true, data: { leads: await Lead.find().sort({ createdAt: -1 }).limit(100).lean() } });
}));
router.patch('/super/leads/:id', protectSuper, requireSuperRole('OWNER', 'SUPPORT'), asyncHandler(async (req, res) => {
  await Lead.findByIdAndUpdate(req.params.id, { status: req.body.status }, { runValidators: true });
  res.json({ success: true });
}));
router.post('/support/tickets', protect, createSupportTicket);

export default router;
