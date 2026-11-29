import { getCachedRestaurantStatus } from '../services/tenantStatusCache.service.js';
import { getCurrentRestaurantId } from '../context/tenantContext.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const PLATFORM_SUPPORT_CONTACT = {
  company: 'HeryxStudio',
  email: 'support@heryxstudio.in',
  phone: '+91-98250-00000',
  whatsapp: 'https://wa.me/919825000000',
};

const isAllowedWhenSuspended = (req) => {
  const path = String(req.originalUrl || req.url || '');
  return (
    path.includes('/auth/login') ||
    path.includes('/auth/logout') ||
    path.includes('/auth/me') ||
    path.includes('/billing/') ||
    path.includes('/support/tickets')
  );
};

export const enforceTenantStatus = asyncHandler(async (req, res, next) => {
  // Superadmin routes are never blocked by a single tenant's suspension
  if (req.user && req.user.role === 'superadmin') {
    return next();
  }

  const restaurantId =
    req.user?.restaurantId || req.session?.restaurantId || getCurrentRestaurantId() || null;

  if (!restaurantId) {
    return next();
  }

  const info = await getCachedRestaurantStatus(restaurantId);
  if (!info) {
    return next();
  }

  req.tenantStatus = info;

  if (info.effectiveStatus === 'PAST_DUE') {
    const warnDays = typeof info.daysLeft === 'number' ? info.daysLeft : 0;
    res.setHeader('X-Billing-Warning', `${warnDays}`);
    res.locals.billingWarning = {
      pastDue: true,
      daysLeft: warnDays,
      currentPeriodEnd: info.currentPeriodEnd,
    };
    return next();
  }

  if (['SUSPENDED', 'CANCELLED'].includes(info.effectiveStatus)) {
    if (isAllowedWhenSuspended(req)) {
      return next();
    }

    // If an active order is already in-flight and the hotel opted into completing active orders,
    // allow read/serve transitions while blocking new order creation
    const isCustomerMenu = req.originalUrl?.includes('/public/menu');
    if (isCustomerMenu) {
      return res.status(403).json({
        success: false,
        code: 'TENANT_SUSPENDED',
        message: 'Online ordering is temporarily unavailable. Please ask the staff to take your order.',
        credit: 'Designed & Developed by HeryxStudio',
      });
    }

    const blockedErr = new ApiError(
      402,
      'Your HeryxStudio subscription is paused. Please settle billing or contact support.'
    );
    blockedErr.code = 'TENANT_SUSPENDED';
    blockedErr.supportContact = PLATFORM_SUPPORT_CONTACT;
    blockedErr.tenantMeta = {
      restaurantName: info.name,
      status: info.effectiveStatus,
      suspendedReason: info.suspendedReason || 'Subscription paused',
      suspendedAt: info.suspendedAt,
      currentPeriodEnd: info.currentPeriodEnd,
    };
    return next(blockedErr);
  }

  next();
});
