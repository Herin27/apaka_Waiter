import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { withoutTenantScope } from '../context/tenantContext.js';

export const protectSuper = asyncHandler(async (req, _res, next) => {
  let token = null;

  if (req.cookies && req.cookies.aw_super_token) {
    token = req.cookies.aw_super_token;
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(new ApiError(401, 'Super admin authentication required.'));
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.SUPER_JWT_SECRET);
  } catch {
    return next(new ApiError(401, 'Invalid or expired super admin session token.'));
  }

  if (decoded.type !== 'SUPERADMIN_SESSION') {
    return next(new ApiError(403, 'Invalid token scope for super admin routes.'));
  }

  const user = await withoutTenantScope(async () => User.findById(decoded.sub));
  if (!user || user.role !== 'superadmin' || user.restaurantId !== null) {
    return next(new ApiError(403, 'Super admin access required.'));
  }

  if (!user.isActive) {
    return next(new ApiError(403, 'Super admin account is deactivated.'));
  }

  if (user.passwordChangedAt && decoded.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
    return next(new ApiError(401, 'Password was changed. Please log in again.'));
  }

  const needsSetup = !user.twoFactorEnabled && (decoded.setupRequired || env.REQUIRE_SUPERADMIN_2FA);
  if (needsSetup && !/\/super\/auth\/(2fa\/(enable|verify)|me|logout)(\?|$)/.test(req.originalUrl)) {
    return next(new ApiError(403, 'Turn on 2FA first: open Settings and scan the QR code.'));
  }

  req.user = user;
  req.superAuth = decoded;
  return withoutTenantScope(() => next());
});

export const requireSuperRole = (...allowedRoles) => {
  return (req, _res, next) => {
    if (!req.user || req.user.role !== 'superadmin') {
      return next(new ApiError(403, 'Super admin access required.'));
    }
    const effectiveSuperRole = req.user.superRole || 'OWNER';
    if (!allowedRoles.includes(effectiveSuperRole)) {
      return next(
        new ApiError(
          403,
          `Super role '${effectiveSuperRole}' is not permitted for this action.`
        )
      );
    }
    next();
  };
};
