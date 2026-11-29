import { runWithTenant, withoutTenantScope } from '../context/tenantContext.js';

export const tenantContextMiddleware = (req, _res, next) => {
  // Superadmin requests start without a default tenant context unless explicitly scoped later
  if (req.user && req.user.role === 'superadmin') {
    return withoutTenantScope(() => next());
  }

  const resolvedRestaurantId =
    req.user?.restaurantId || req.session?.restaurantId || null;

  return runWithTenant(resolvedRestaurantId, () => next());
};
