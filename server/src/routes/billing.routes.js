import { Router } from 'express';
import {
  listPlans,
  createPlan,
  updatePlan,
  resetDefaultPlans,
  assignRestaurantSubscription,
  listAllInvoices,
  createManualInvoice,
  markInvoicePaidManual,
  voidInvoice,
  downloadInvoicePdf,
  getRevenueOverview,
  getPlatformSettings,
  updatePlatformSettings,
  triggerBillingJobManual,
  getHotelBillingSummary,
  createHotelRazorpayOrder,
  verifyHotelRazorpayPayment,
  handleRazorpayWebhook,
} from '../controllers/billing.controller.js';
import { protectSuper, requireSuperRole } from '../middleware/superAuth.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

// Razorpay Webhook (public signature-verified)
router.post('/payments/razorpay/webhook', handleRazorpayWebhook);

// Superadmin Billing & Plans Routes
router.get('/super/plans', protectSuper, requireSuperRole('OWNER', 'FINANCE', 'SUPPORT'), listPlans);
router.post('/super/plans', protectSuper, requireSuperRole('OWNER', 'FINANCE'), createPlan);
router.post('/super/plans/seed-defaults', protectSuper, requireSuperRole('OWNER', 'FINANCE'), resetDefaultPlans);
router.patch('/super/plans/:id', protectSuper, requireSuperRole('OWNER', 'FINANCE'), updatePlan);
router.post('/super/subscriptions/assign', protectSuper, requireSuperRole('OWNER', 'FINANCE'), assignRestaurantSubscription);

router.get('/super/invoices', protectSuper, requireSuperRole('OWNER', 'FINANCE', 'SUPPORT'), listAllInvoices);
router.post('/super/invoices', protectSuper, requireSuperRole('OWNER', 'FINANCE'), createManualInvoice);
router.post('/super/invoices/:id/mark-paid', protectSuper, requireSuperRole('OWNER', 'FINANCE'), markInvoicePaidManual);
router.post('/super/invoices/:id/void', protectSuper, requireSuperRole('OWNER', 'FINANCE'), voidInvoice);
router.get('/super/invoices/:id/pdf', protectSuper, requireSuperRole('OWNER', 'FINANCE', 'SUPPORT'), downloadInvoicePdf);

router.get('/super/revenue', protectSuper, requireSuperRole('OWNER', 'FINANCE'), getRevenueOverview);
router.get('/super/platform-settings', protectSuper, requireSuperRole('OWNER', 'FINANCE'), getPlatformSettings);
router.patch('/super/platform-settings', protectSuper, requireSuperRole('OWNER'), updatePlatformSettings);
router.post('/super/billing/run-job', protectSuper, requireSuperRole('OWNER', 'FINANCE'), triggerBillingJobManual);

// Hotel Admin Self-Service Billing Routes
router.get('/admin/billing', protect, authorize('admin', 'superadmin'), getHotelBillingSummary);
router.post('/admin/billing/pay', protect, authorize('admin', 'superadmin'), createHotelRazorpayOrder);
router.post('/admin/billing/verify', protect, authorize('admin', 'superadmin'), verifyHotelRazorpayPayment);

export default router;
