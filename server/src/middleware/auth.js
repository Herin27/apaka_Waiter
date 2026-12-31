import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/index.js";
import { enforceTenantStatus } from "./enforceTenantStatus.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { runWithTenant, withoutTenantScope } from "../context/tenantContext.js";

export const protect = asyncHandler(async (req, res, next) => {
  let token = null;

  if (req.cookies && req.cookies.aw_token) {
    token = req.cookies.aw_token;
  } else if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer ")
  ) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return next(new ApiError(401, "Authentication required. Please log in."));
  }

  const decoded = jwt.verify(token, env.JWT_SECRET);

  const user = await withoutTenantScope(async () => {
    return User.findById(decoded.sub);
  });

  if (!user) {
    return next(new ApiError(401, "User account no longer exists."));
  }

  if (!user.isActive) {
    return next(
      new ApiError(
        403,
        "Your account has been deactivated. Contact an administrator.",
      ),
    );
  }

  if (
    user.role !== "superadmin" &&
    decoded.restaurantId &&
    String(decoded.restaurantId) !== String(user.restaurantId)
  ) {
    return next(
      new ApiError(401, "Token tenant mismatch. Please log in again."),
    );
  }

  // Tokens made before the last password change are no longer valid
  if (user.passwordChangedAt && decoded.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
    return next(new ApiError(401, "Password was changed. Please log in again."));
  }

  req.user = user;

  if (user.role === "superadmin") {
    return withoutTenantScope(() => next());
  }

  if (!user.restaurantId) {
    return next(
      new ApiError(403, "User is not bound to any restaurant tenant."),
    );
  }

  // Checked here because only now do we know which hotel is calling
  return runWithTenant(user.restaurantId, () => enforceTenantStatus(req, res, next));
});

export const authorize = (...roles) => {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required."));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `Access denied. Role '${req.user.role}' is not authorized for this resource.`,
        ),
      );
    }

    next();
  };
};

export const branchScope = (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, "Authentication required."));
  }

  if (req.user.role === "superadmin") {
    req.scopeFilter = {};
    if (req.query.restaurantId)
      req.scopeFilter.restaurantId = req.query.restaurantId;
    if (req.query.branchId) req.scopeFilter.branchId = req.query.branchId;
    return withoutTenantScope(() => next());
  }

  if (!req.user.restaurantId) {
    return next(
      new ApiError(403, "User is not associated with any restaurant."),
    );
  }

  if (req.body && typeof req.body === "object" && "restaurantId" in req.body) {
    delete req.body.restaurantId;
  }

  req.scopeFilter = {
    restaurantId: req.user.restaurantId,
    ...(req.user.branchId ? { branchId: req.user.branchId } : {}),
  };

  const requestedBranchId =
    req.params.branchId || req.body?.branchId || req.query?.branchId;
  if (
    requestedBranchId &&
    req.user.branchId &&
    String(requestedBranchId) !== String(req.user.branchId)
  ) {
    return next(new ApiError(404, "Resource not found."));
  }

  return runWithTenant(req.user.restaurantId, () => next());
};
