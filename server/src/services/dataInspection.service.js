import { DataAccessLog, ErrorLog } from '../models/index.js';
import { withoutTenantScope } from '../context/tenantContext.js';

export const maskPhone = (phone = '') => {
  const digits = String(phone || '');
  if (digits.length < 4) return '******';
  return `${digits.slice(0, 2)}${'x'.repeat(Math.max(2, digits.length - 4))}${digits.slice(-2)}`;
};

export const maskEmail = (email = '') => {
  const str = String(email || '').trim();
  const atIdx = str.indexOf('@');
  if (atIdx <= 1) return '***@***';
  return `${str.slice(0, 2)}***${str.slice(atIdx)}`;
};

export const logDataAccess = async ({
  req,
  restaurantId,
  section,
  mode = 'INSPECT',
  reason = '',
}) => {
  try {
    const actor = req?.user || null;
    const ip =
      req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      req?.ip ||
      req?.socket?.remoteAddress ||
      '';
    const userAgent = req?.headers?.['user-agent'] || '';

    return await withoutTenantScope(async () =>
      DataAccessLog.create({
        actorId: actor?._id || null,
        actorEmail: actor?.email || req?.impersonatedBy?.email || '',
        superRole: actor?.superRole || (req?.impersonatedBy ? 'SUPPORT' : 'OWNER'),
        restaurantId,
        section,
        mode,
        reason: String(reason || ''),
        ip,
        userAgent,
        accessedAt: new Date(),
      })
    );
  } catch (err) {
    console.error('⚠️ Failed to write DataAccessLog:', err.message);
    return null;
  }
};

export const recordDiagnosticError = async ({
  restaurantId = null,
  source = 'API',
  method = '',
  path = '',
  statusCode = 500,
  message = 'Unhandled error',
  meta = {},
}) => {
  try {
    if (!restaurantId) return null;
    return await withoutTenantScope(async () =>
      ErrorLog.create({
        restaurantId,
        source,
        method,
        path,
        statusCode,
        message: String(message).slice(0, 500),
        meta,
      })
    );
  } catch {
    return null;
  }
};
