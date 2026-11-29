import { Restaurant } from '../models/index.js';
import { withoutTenantScope, getCurrentRestaurantId } from '../context/tenantContext.js';
import { hasFeature } from '../services/featureFlags.service.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const requireFeature = (featureKey) => {
  return asyncHandler(async (req, _res, next) => {
    if (req.user?.role === 'superadmin') return next();
    const restaurantId = req.user?.restaurantId || req.session?.restaurantId || getCurrentRestaurantId();
    if (!restaurantId) return next();

    const rest = await withoutTenantScope(async () =>
      Restaurant.findById(restaurantId).select('featureFlags planCode').lean()
    );

    if (!hasFeature(rest, featureKey)) {
      return next(
        new ApiError(
          403,
          `Feature '${featureKey}' is not enabled on your current plan (${rest?.planCode || 'STARTER'}). Upgrade to unlock.`
        )
      );
    }

    next();
  });
};
