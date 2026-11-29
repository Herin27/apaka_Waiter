import { ActivityLog, Branch } from '../models/index.js';
import { getCurrentRestaurantId, withoutTenantScope } from '../context/tenantContext.js';

export const logActivity = async ({
  restaurantId = null,
  branchId,
  userId = null,
  actorRole = 'SYSTEM',
  action,
  entityType,
  entityId = '',
  details = {},
}) => {
  try {
    if (!branchId) return null;
    let resolvedRestaurantId = restaurantId || getCurrentRestaurantId();

    if (!resolvedRestaurantId) {
      const branch = await withoutTenantScope(() =>
        Branch.findById(branchId).select('restaurantId').lean()
      );
      resolvedRestaurantId = branch?.restaurantId || null;
    }
    if (!resolvedRestaurantId) return null;

    return await withoutTenantScope(() =>
      ActivityLog.create({
        restaurantId: resolvedRestaurantId,
        branchId,
        userId,
        actorRole,
        action,
        entityType,
        entityId: String(entityId || ''),
        details,
      })
    );
  } catch (error) {
    console.error('⚠️ Failed to write ActivityLog:', error.message);
    return null;
  }
};
