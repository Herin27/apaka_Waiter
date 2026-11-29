import { Branch, MenuItem, Restaurant, Table, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { withoutTenantScope } from '../context/tenantContext.js';

export const enforcePlanLimit = (resourceType) => {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user || req.user.role === 'superadmin') {
      return next();
    }

    const restaurantId = req.user.restaurantId;
    if (!restaurantId) {
      return next(new ApiError(403, 'Restaurant context missing.'));
    }

    const restaurant = await withoutTenantScope(async () =>
      Restaurant.findById(restaurantId).select('limits').lean()
    );

    const limits = restaurant?.limits || {};

    if (resourceType === 'branches' && typeof limits.maxBranches === 'number') {
      const count = await withoutTenantScope(async () =>
        Branch.countDocuments({ restaurantId })
      );
      if (count >= limits.maxBranches) {
        return next(new ApiError(403, 'Plan limit reached: maximum branches allowed by your plan.'));
      }
    }

    if (resourceType === 'tables' && typeof limits.maxTables === 'number') {
      const count = await withoutTenantScope(async () =>
        Table.countDocuments({ restaurantId })
      );
      if (count >= limits.maxTables) {
        return next(new ApiError(403, 'Plan limit reached: maximum tables allowed by your plan.'));
      }
    }

    if (resourceType === 'staff' && typeof limits.maxStaff === 'number') {
      const count = await withoutTenantScope(async () =>
        User.countDocuments({ restaurantId, isActive: true })
      );
      if (count >= limits.maxStaff) {
        return next(new ApiError(403, 'Plan limit reached: maximum active staff allowed by your plan.'));
      }
    }

    if (resourceType === 'menuItems' && typeof limits.maxMenuItems === 'number') {
      const count = await withoutTenantScope(async () =>
        MenuItem.countDocuments({ restaurantId })
      );
      if (count >= limits.maxMenuItems) {
        return next(new ApiError(403, 'Plan limit reached: maximum menu items allowed by your plan.'));
      }
    }

    next();
  });
};
