import { Restaurant } from '../models/index.js';
import { withoutTenantScope, setActiveTenantOnRequest } from '../context/tenantContext.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const resolveTenantDomain = asyncHandler(async (req, _res, next) => {
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(':')[0]
    .trim()
    .toLowerCase();

  const rootDomain = String(process.env.PLATFORM_ROOT_DOMAIN || '').trim().toLowerCase();

  if (!hostHeader || ['localhost', '127.0.0.1'].includes(hostHeader)) {
    return next();
  }

  // Check if host is a custom domain configured on a restaurant
  const customRest = await withoutTenantScope(async () =>
    Restaurant.findOne({ customDomain: hostHeader, customDomainVerified: true })
      .select('_id name slug status')
      .lean()
  );

  if (customRest) {
    req.resolvedTenant = customRest;
    setActiveTenantOnRequest(customRest._id);
    return next();
  }

  // Check subdomain {slug}.{rootDomain}
  if (rootDomain && hostHeader.endsWith(`.${rootDomain}`)) {
    const sub = hostHeader.slice(0, -(rootDomain.length + 1));
    if (sub && !['www', 'api', 'app', 'super'].includes(sub)) {
      const subRest = await withoutTenantScope(async () =>
        Restaurant.findOne({ slug: sub, isDeleted: { $ne: true } })
          .select('_id name slug status')
          .lean()
      );
      if (subRest) {
        req.resolvedTenant = subRest;
        setActiveTenantOnRequest(subRest._id);
      }
    }
  }

  next();
});
