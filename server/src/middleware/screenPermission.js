import { Plan, Restaurant } from '../models/index.js';
import { withoutTenantScope } from '../context/tenantContext.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLE_DEFAULT_SCREENS } from '../utils/screenPermissions.js';

export const resolveUserScreens = async (user) => {
  if (!user) return [];
  if (user.role === 'superadmin') {
    return ROLE_DEFAULT_SCREENS.superadmin;
  }

  const roleDefaults = ROLE_DEFAULT_SCREENS[user.role] || [];
  let base = Array.isArray(user.allowedScreens) ? [...user.allowedScreens] : [...roleDefaults];

  if (user.restaurantId) {
    const [rest, plan] = await withoutTenantScope(async () =>
      Promise.all([
        Restaurant.findById(user.restaurantId).select('allowedScreens planCode').lean(),
        Plan.findOne({ code: user.restaurant?.planCode || undefined }).select('allowedScreens').lean(),
      ])
    );

    const activePlan =
      plan ||
      (rest?.planCode
        ? await withoutTenantScope(async () => Plan.findOne({ code: rest.planCode }).select('allowedScreens').lean())
        : null);

    const boundary = Array.isArray(rest?.allowedScreens)
      ? rest.allowedScreens
      : Array.isArray(activePlan?.allowedScreens)
      ? activePlan.allowedScreens
      : null;

    if (boundary) {
      const bSet = new Set(boundary);
      base = base.filter((sc) => bSet.has(sc));
    }
  }

  return Array.from(new Set(base));
};

export const requireScreen = (screenKey) => {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (req.user.role === 'superadmin') {
      return next();
    }
    const screens = req.user.allowedScreens || (await resolveUserScreens(req.user));
    if (!screens.includes(screenKey)) {
      return next(
        new ApiError(
          403,
          `Access to screen '${screenKey}' is not enabled for your account or package.`
        )
      );
    }
    next();
  });
};
