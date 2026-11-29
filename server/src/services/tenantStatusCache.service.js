import NodeCache from 'node-cache';
import { Restaurant } from '../models/index.js';
import { withoutTenantScope } from '../context/tenantContext.js';

const statusCache = new NodeCache({ stdTTL: 30, checkperiod: 15 });

const cacheKeyFor = (restaurantId) => `tenant_status:${String(restaurantId)}`;

export const getCachedRestaurantStatus = async (restaurantId) => {
  if (!restaurantId) return null;
  const key = cacheKeyFor(restaurantId);
  const cached = statusCache.get(key);
  if (cached) return cached;

  const doc = await withoutTenantScope(async () =>
    Restaurant.findById(restaurantId)
      .select(
        'name slug status trialEndsAt currentPeriodEnd graceDays suspendedAt suspendedReason suspendedBy settings.allowActiveOrdersToComplete'
      )
      .lean()
  );

  if (!doc) return null;

  const now = Date.now();
  let effectiveStatus = doc.status;
  let daysLeft = null;

  if (doc.status === 'TRIAL' && doc.trialEndsAt) {
    const endMs = new Date(doc.trialEndsAt).getTime();
    if (now > endMs) {
      effectiveStatus = 'PAST_DUE';
      const graceMs = Number(doc.graceDays ?? 5) * 86400000;
      daysLeft = Math.max(0, Math.ceil((endMs + graceMs - now) / 86400000));
    } else {
      daysLeft = Math.max(0, Math.ceil((endMs - now) / 86400000));
    }
  } else if (doc.status === 'PAST_DUE') {
    const baseMs = doc.currentPeriodEnd
      ? new Date(doc.currentPeriodEnd).getTime()
      : now;
    const graceMs = Number(doc.graceDays ?? 5) * 86400000;
    daysLeft = Math.max(0, Math.ceil((baseMs + graceMs - now) / 86400000));
  } else if (doc.currentPeriodEnd) {
    daysLeft = Math.ceil((new Date(doc.currentPeriodEnd).getTime() - now) / 86400000);
  }

  const snapshot = {
    restaurantId: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    rawStatus: doc.status,
    effectiveStatus,
    daysLeft,
    suspendedAt: doc.suspendedAt || null,
    suspendedReason: doc.suspendedReason || '',
    currentPeriodEnd: doc.currentPeriodEnd || null,
    trialEndsAt: doc.trialEndsAt || null,
    allowActiveOrdersToComplete: Boolean(doc.settings?.allowActiveOrdersToComplete),
  };

  statusCache.set(key, snapshot);
  return snapshot;
};

export const invalidateRestaurantStatusCache = (restaurantId) => {
  if (!restaurantId) return;
  statusCache.del(cacheKeyFor(restaurantId));
};

export const clearAllRestaurantStatusCache = () => {
  statusCache.flushAll();
};
