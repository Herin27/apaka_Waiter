import { Router } from 'express';
import {
  getHotelDataOverview,
  browseHotelDataSection,
  revealHotelCustomerPii,
  getHotelDataAnalytics,
  getHotelDiagnostics,
  issueSupportImpersonationToken,
  exportHotelDataArchive,
  downloadExportArchive,
  getHotelPlatformAccessLogs,
} from '../controllers/dataInspection.controller.js';
import { protectSuper, requireSuperRole } from '../middleware/superAuth.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

const superReadRoles = requireSuperRole('OWNER', 'FINANCE', 'SUPPORT');

router.get('/super/restaurants/:id/data/overview', protectSuper, superReadRoles, getHotelDataOverview);
router.get('/super/restaurants/:id/data/browse', protectSuper, superReadRoles, browseHotelDataSection);
router.post('/super/restaurants/:id/data/reveal-pii', protectSuper, requireSuperRole('OWNER', 'FINANCE'), revealHotelCustomerPii);
router.get('/super/restaurants/:id/data/analytics', protectSuper, superReadRoles, getHotelDataAnalytics);
router.get('/super/restaurants/:id/data/diagnostics', protectSuper, superReadRoles, getHotelDiagnostics);

router.post(
  '/super/restaurants/:id/impersonate',
  protectSuper,
  requireSuperRole('OWNER', 'SUPPORT'),
  issueSupportImpersonationToken
);

router.post(
  '/super/restaurants/:id/export',
  protectSuper,
  requireSuperRole('OWNER'),
  exportHotelDataArchive
);

router.get('/super/exports/:exportId/download', protectSuper, requireSuperRole('OWNER'), downloadExportArchive);

// Hotel Admin Transparency Log
router.get('/admin/access-logs', protect, authorize('admin', 'superadmin'), getHotelPlatformAccessLogs);

export default router;
