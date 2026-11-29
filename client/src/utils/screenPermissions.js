export const ALL_SCREENS = [
  { key: 'admin', label: 'Admin Overview', path: '/dashboard/admin', defaultRoles: ['admin'] },
  { key: 'waiter', label: 'Waiter Floor', path: '/dashboard/waiter', defaultRoles: ['admin', 'waiter'] },
  { key: 'kitchen', label: 'Kitchen KDS', path: '/dashboard/kitchen', defaultRoles: ['admin', 'kitchen'] },
  { key: 'cashier', label: 'Cashier POS', path: '/dashboard/cashier', defaultRoles: ['admin', 'cashier'] },
  { key: 'analytics', label: 'Analytics', path: '/dashboard/admin/analytics', defaultRoles: ['admin'] },
  { key: 'floor', label: 'Floor Editor', path: '/dashboard/admin/floor', defaultRoles: ['admin'] },
  { key: 'menu', label: 'Menu Manager', path: '/dashboard/admin/menu', defaultRoles: ['admin'] },
  { key: 'inventory', label: 'Inventory', path: '/dashboard/admin/inventory', defaultRoles: ['admin', 'kitchen'] },
  { key: 'tables', label: 'Tables & QR', path: '/dashboard/admin/tables', defaultRoles: ['admin'] },
  { key: 'staff', label: 'Staff & Roles', path: '/dashboard/admin/staff', defaultRoles: ['admin'] },
  { key: 'coupons', label: 'Coupons', path: '/dashboard/admin/coupons', defaultRoles: ['admin'] },
  { key: 'customers', label: 'Customers', path: '/dashboard/admin/customers', defaultRoles: ['admin'] },
  { key: 'feedback', label: 'Feedback', path: '/dashboard/admin/feedback', defaultRoles: ['admin'] },
  { key: 'settings', label: 'Settings', path: '/dashboard/admin/settings', defaultRoles: ['admin'] },
  { key: 'logs', label: 'Activity Logs', path: '/dashboard/admin/logs', defaultRoles: ['admin'] },
  { key: 'billing', label: 'Billing', path: '/dashboard/admin/billing', defaultRoles: ['admin'] },
];

export const ROLE_DEFAULT_SCREENS = {
  admin: ALL_SCREENS.map((s) => s.key),
  waiter: ['waiter'],
  kitchen: ['kitchen', 'inventory'],
  cashier: ['cashier'],
  superadmin: ALL_SCREENS.map((s) => s.key),
};

export const computeEffectiveScreens = ({ user, restaurant, plan }) => {
  if (!user) return [];
  if (user.role === 'superadmin') return ALL_SCREENS.map((s) => s.key);

  const roleDefaults = ROLE_DEFAULT_SCREENS[user.role] || [];
  const planScreens = Array.isArray(plan?.allowedScreens) ? plan.allowedScreens : null;
  const hotelScreens = Array.isArray(restaurant?.allowedScreens) ? restaurant.allowedScreens : planScreens;

  let baseSet = new Set(roleDefaults);

  // If user has explicit allowedScreens array configured by Super Admin, use that as base set
  if (Array.isArray(user.allowedScreens)) {
    baseSet = new Set(user.allowedScreens);
  }

  // Intersect with hotel/package allowed screens if configured on hotel or plan
  const boundaryScreens = Array.isArray(restaurant?.allowedScreens)
    ? restaurant.allowedScreens
    : planScreens;

  if (Array.isArray(boundaryScreens)) {
    const boundarySet = new Set(boundaryScreens);
    return Array.from(baseSet).filter((k) => boundarySet.has(k));
  }

  return Array.from(baseSet);
};
