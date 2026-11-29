import { Router } from 'express';
import {
  createDemoLead,
  getDemoPublicInfo,
  simulateRandomCustomerOrder,
  listAllRestaurants,
  createRestaurantWithAdmin,
  createHotelUserWithPermissions,
  updateHotelUserPermissions,
  deleteHotelUser,
  createHotelMenuItemBySuper,
  updateHotelMenuItemBySuper,
  deleteHotelMenuItemBySuper,
  createHotelTableBySuper,
  updateHotelTableBySuper,
  deleteHotelTableBySuper,
  uploadDishImageBySuper,
  getRestaurantDetail,
  updateRestaurantConfig,
  suspendRestaurant,
  reactivateRestaurant,
  pauseRestaurant,
  cancelRestaurant,
  extendRestaurantTrial,
  extendRestaurantDueDate,
  resetRestaurantAdminPassword,
  resendRestaurantWelcome,
  softDeleteRestaurant,
  bulkHotelAction,
  toggleRestaurantStatus,
} from '../controllers/superadmin.controller.js';
import { protect, authorize } from '../middleware/auth.js';
import { protectSuper, requireSuperRole } from '../middleware/superAuth.js';
import { uploadImage } from '../middleware/upload.js';
import superAuthRoutes from './superAuth.routes.js';

const router = Router();

// Public Landing & Demo Routes
router.post('/public/leads', createDemoLead);
router.get('/public/demo/info', getDemoPublicInfo);

// Admin-only Customer Order Simulator
router.post(
  '/demo/simulate-customer',
  protect,
  authorize('admin', 'superadmin'),
  simulateRandomCustomerOrder
);

// Superadmin Auth, 2FA, Team & Audit Logs
router.use('/super', superAuthRoutes);

// Superadmin Dish Photo Upload
router.post(
  '/super/upload-image',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE', 'SUPPORT'),
  uploadImage.single('image'),
  uploadDishImageBySuper
);

// Superadmin Hotel / Tenant Management
router.get(
  '/super/restaurants',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE', 'SUPPORT'),
  listAllRestaurants
);
router.post(
  '/super/restaurants',
  protectSuper,
  requireSuperRole('OWNER'),
  createRestaurantWithAdmin
);
router.post(
  '/super/restaurants/:id/users',
  protectSuper,
  requireSuperRole('OWNER'),
  createHotelUserWithPermissions
);
router.patch(
  '/super/restaurants/:id/users/:userId/permissions',
  protectSuper,
  requireSuperRole('OWNER'),
  updateHotelUserPermissions
);
router.delete(
  '/super/restaurants/:id/users/:userId',
  protectSuper,
  requireSuperRole('OWNER'),
  deleteHotelUser
);

// Superadmin Menu & Table Management for any Hotel
router.post(
  '/super/restaurants/:id/menu-items',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  createHotelMenuItemBySuper
);
router.patch(
  '/super/restaurants/:id/menu-items/:itemId',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  updateHotelMenuItemBySuper
);
router.delete(
  '/super/restaurants/:id/menu-items/:itemId',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  deleteHotelMenuItemBySuper
);
router.post(
  '/super/restaurants/:id/tables',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  createHotelTableBySuper
);
router.patch(
  '/super/restaurants/:id/tables/:tableId',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  updateHotelTableBySuper
);
router.delete(
  '/super/restaurants/:id/tables/:tableId',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  deleteHotelTableBySuper
);

router.post(
  '/super/restaurants/bulk',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  bulkHotelAction
);
router.get(
  '/super/restaurants/:id',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE', 'SUPPORT'),
  getRestaurantDetail
);
router.patch(
  '/super/restaurants/:id',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  updateRestaurantConfig
);
router.post(
  '/super/restaurants/:id/suspend',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  suspendRestaurant
);
router.post(
  '/super/restaurants/:id/reactivate',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  reactivateRestaurant
);
router.post(
  '/super/restaurants/:id/pause',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  pauseRestaurant
);
router.post(
  '/super/restaurants/:id/cancel',
  protectSuper,
  requireSuperRole('OWNER'),
  cancelRestaurant
);
router.post(
  '/super/restaurants/:id/extend-trial',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  extendRestaurantTrial
);
router.post(
  '/super/restaurants/:id/extend-due-date',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  extendRestaurantDueDate
);
router.post(
  '/super/restaurants/:id/reset-admin-password',
  protectSuper,
  requireSuperRole('OWNER'),
  resetRestaurantAdminPassword
);
router.post(
  '/super/restaurants/:id/resend-welcome',
  protectSuper,
  requireSuperRole('OWNER', 'SUPPORT'),
  resendRestaurantWelcome
);
router.delete(
  '/super/restaurants/:id',
  protectSuper,
  requireSuperRole('OWNER'),
  softDeleteRestaurant
);
router.patch(
  '/super/restaurants/:id/toggle-status',
  protectSuper,
  requireSuperRole('OWNER', 'FINANCE'),
  toggleRestaurantStatus
);

export default router;
