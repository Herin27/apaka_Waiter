import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const attachImpersonationContext = (req, _res, next) => {
  const impToken = req.headers['x-impersonation-token'];
  if (!impToken) return next();

  try {
    const decoded = jwt.verify(String(impToken), env.SUPER_JWT_SECRET);
    if (decoded.type !== 'SUPPORT_IMPERSONATION') {
      return next(new ApiError(401, 'Invalid impersonation token type.'));
    }

    req.impersonation = {
      readOnly: true,
      restaurantId: decoded.restaurantId,
      impersonatedBy: decoded.impersonatedBy,
      superRole: decoded.superRole,
      reason: decoded.reason,
      expiresAt: decoded.exp ? new Date(decoded.exp * 1000) : null,
    };

    const method = String(req.method || 'GET').toUpperCase();
    const isLogout = req.originalUrl?.includes('/auth/logout');
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && !isLogout) {
      return next(
        new ApiError(
          403,
          'Support impersonation mode is strictly READ-ONLY. Write operations are blocked.'
        )
      );
    }

    next();
  } catch {
    return next(new ApiError(401, 'Support impersonation token invalid or expired.'));
  }
};
