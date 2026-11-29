import { SuperAdminAuditLog } from '../models/index.js';
import { withoutTenantScope } from '../context/tenantContext.js';

export const logSuperAction = async (
  req,
  action,
  targetRestaurantId = null,
  before = null,
  after = null,
  note = ''
) => {
  try {
    const actor = req?.user || null;
    const ip =
      req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      req?.ip ||
      req?.socket?.remoteAddress ||
      '';
    const userAgent = req?.headers?.['user-agent'] || '';

    return await withoutTenantScope(async () =>
      SuperAdminAuditLog.create({
        actorId: actor?._id || null,
        actorEmail: actor?.email || req?.body?.email || '',
        superRole: actor?.superRole || (actor?.role === 'superadmin' ? 'OWNER' : 'UNKNOWN'),
        action,
        targetRestaurantId: targetRestaurantId || null,
        before,
        after,
        note: String(note || ''),
        ip,
        userAgent,
        timestamp: new Date(),
      })
    );
  } catch (err) {
    console.error('⚠️ Failed to write SuperAdminAuditLog:', err.message);
    return null;
  }
};
