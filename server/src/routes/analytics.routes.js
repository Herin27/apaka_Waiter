import { Router } from 'express';
import {
  getAnalyticsDashboard,
  listIngredients,
  createIngredient,
  adjustIngredientStock,
  deleteIngredient,
  updateMenuItemRecipe,
  listCustomers,
  listFeedbacks,
  replyToFeedback,
  getWebPushConfig,
  subscribeWebPush,
} from '../controllers/analytics.controller.js';
import { protect, authorize, branchScope } from '../middleware/auth.js';

const router = Router();

// Analytics
router.get('/analytics', protect, branchScope, authorize('admin', 'superadmin'), getAnalyticsDashboard);

// Inventory & Recipes
router.get('/inventory', protect, branchScope, authorize('admin', 'kitchen', 'superadmin'), listIngredients);
router.post('/inventory', protect, branchScope, authorize('admin', 'superadmin'), createIngredient);
router.patch('/inventory/:id/adjust', protect, branchScope, authorize('admin', 'kitchen', 'superadmin'), adjustIngredientStock);
router.delete('/inventory/:id', protect, branchScope, authorize('admin', 'superadmin'), deleteIngredient);
router.patch('/inventory/recipe/:menuItemId', protect, branchScope, authorize('admin', 'superadmin'), updateMenuItemRecipe);

// Customers / Loyalty
router.get('/customers', protect, branchScope, authorize('admin', 'cashier', 'superadmin'), listCustomers);

// Feedback Management
router.get('/feedback', protect, branchScope, authorize('admin', 'superadmin'), listFeedbacks);
router.patch('/feedback/:id/reply', protect, branchScope, authorize('admin', 'superadmin'), replyToFeedback);

// Web Push Subscriptions
router.get('/push/vapid-public-key', getWebPushConfig);
router.post('/push/subscribe', subscribeWebPush);

export default router;
