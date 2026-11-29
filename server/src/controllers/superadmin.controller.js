import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import {
  ActivityLog,
  Branch,
  Category,
  Coupon,
  Customer,
  Feedback,
  Ingredient,
  Lead,
  MenuItem,
  Order,
  Payment,
  Plan,
  PlatformInvoice,
  Restaurant,
  Subscription,
  SuperAdminAuditLog,
  SupportTicket,
  Table,
  TableSession,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { signTableToken } from '../utils/signTableToken.js';
import { generateOrderNo } from '../utils/generateOrderNo.js';
import { emitToBranch, emitToRestaurant, emitToSuper, disconnectRestaurantSockets } from '../sockets/index.js';
import { withoutTenantScope } from '../context/tenantContext.js';
import { logSuperAction } from '../services/superAudit.service.js';
import { sendPlatformEmail } from '../services/mail.service.js';
import { seedStarterMenuForBranch } from '../services/menuTemplate.service.js';
import { invalidateRestaurantStatusCache } from '../services/tenantStatusCache.service.js';
import { ALL_SCREENS, ROLE_DEFAULT_SCREENS } from '../utils/screenPermissions.js';

const requireReason = (reason, actionLabel) => {
  const clean = String(reason || '').trim();
  if (!clean) {
    throw new ApiError(400, `A reason is required to ${actionLabel}.`);
  }
  return clean;
};

const emitStatusChange = (restaurant) => {
  invalidateRestaurantStatusCache(restaurant._id);

  const payload = {
    restaurantId: String(restaurant._id),
    status: restaurant.status,
    suspendedReason: restaurant.suspendedReason || '',
    currentPeriodEnd: restaurant.currentPeriodEnd || null,
    trialEndsAt: restaurant.trialEndsAt || null,
  };

  emitToRestaurant(restaurant._id, 'restaurant:status', payload);
  emitToSuper('restaurant:status', payload);

  if (['SUSPENDED', 'CANCELLED'].includes(restaurant.status)) {
    disconnectRestaurantSockets(restaurant._id, payload);
  }
};

export const createDemoLead = asyncHandler(async (req, res, next) => {
  const { name, email, phone, restaurantName, tablesCount, planInterest, notes } = req.body;
  if (!name || !email || !restaurantName) {
    return next(new ApiError(400, 'Name, email, and restaurant name are required.'));
  }

  const lead = await withoutTenantScope(async () =>
    Lead.create({
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      phone: String(phone || '').trim(),
      restaurantName: String(restaurantName).trim(),
      tablesCount: Number(tablesCount || 10),
      planInterest: planInterest || 'GROWTH',
      notes: String(notes || '').trim(),
    })
  );

  await sendPlatformEmail({
    to: lead.email,
    subject: `Aapka Waiter Demo Request — ${lead.restaurantName}`,
    text: `Hi ${lead.name}, we received your demo request for ${lead.restaurantName} (${lead.planInterest} plan).`,
  });

  res.status(201).json({
    success: true,
    data: {
      message: 'Demo request received! Our hospitality team will reach out shortly.',
      lead,
    },
  });
});

export const getDemoPublicInfo = asyncHandler(async (_req, res, next) => {
  let branch = await withoutTenantScope(async () =>
    Branch.findOne({ slug: 'demo-cafe', isActive: true }).lean()
  );
  if (!branch) {
    branch = await withoutTenantScope(async () =>
      Branch.findOne({ isActive: true }).sort({ createdAt: 1 }).lean()
    );
  }
  if (!branch) {
    return next(new ApiError(404, 'No active hotel/branch available for live demo yet. Create a hotel first.'));
  }

  let tableDoc = await withoutTenantScope(async () =>
    Table.findOne({ branchId: branch._id, name: 'T1', isActive: true }).lean()
  );
  if (!tableDoc) {
    tableDoc = await withoutTenantScope(async () =>
      Table.findOne({ branchId: branch._id, isActive: true }).sort({ name: 1 }).lean()
    );
  }
  if (!tableDoc) {
    return next(new ApiError(404, 'No active table found on this branch yet.'));
  }

  res.status(200).json({
    success: true,
    data: {
      branchSlug: branch.slug,
      branchName: branch.name,
      qrToken: tableDoc.qrToken,
      tableName: tableDoc.name,
    },
  });
});

export const simulateRandomCustomerOrder = asyncHandler(async (req, res, next) => {
  const branchId = req.body?.branchId || req.user.branchId;
  const branch = await Branch.findById(branchId);
  if (!branch) return next(new ApiError(404, 'Branch not found.'));

  const tables = await Table.find({ branchId: branch._id, isActive: true });
  const menuItems = await MenuItem.find({ branchId: branch._id, isAvailable: true });
  if (!tables.length || !menuItems.length) {
    return next(new ApiError(400, 'Need active tables and menu items to simulate an order.'));
  }

  const chosenTable = tables[Math.floor(Math.random() * tables.length)];
  const itemA = menuItems[Math.floor(Math.random() * menuItems.length)];
  const itemB = menuItems[Math.floor(Math.random() * menuItems.length)];

  let session = await TableSession.findOne({
    branchId: branch._id,
    tableId: chosenTable._id,
    status: 'OPEN',
  });
  if (!session) {
    session = await TableSession.create({
      restaurantId: branch.restaurantId,
      branchId: branch._id,
      tableId: chosenTable._id,
      status: 'OPEN',
      guests: [{ id: `sim_${nanoid(6)}`, nickname: 'Simulated Guest' }],
      cart: [],
    });
  }

  const orderItems = [itemA, itemB].map((m) => ({
    menuItemId: m._id,
    name: m.name.en,
    price: m.price,
    qty: 1,
    station: 'KITCHEN',
    status: 'PLACED',
    addedByGuest: 'Simulated Guest',
  }));

  const subtotal = orderItems.reduce((s, i) => s + i.price * i.qty, 0);
  const tax = Math.round(subtotal * 0.05);
  const total = subtotal + tax;
  const orderNo = await generateOrderNo(branch._id);

  const order = await Order.create({
    restaurantId: branch.restaurantId,
    branchId: branch._id,
    sessionId: session._id,
    tableId: chosenTable._id,
    orderNo,
    status: 'PLACED',
    items: orderItems,
    subtotal,
    tax,
    total,
    idempotencyKey: `sim_${Date.now()}_${nanoid(6)}`,
    placedBy: 'CUSTOMER',
    events: [{ from: null, to: 'PLACED', by: 'Simulator', at: new Date() }],
  });

  chosenTable.status = 'WAITING';
  await chosenTable.save();

  const populated = await Order.findById(order._id).populate('tableId', 'name section');
  emitToBranch(branch._id, 'order:new', { order: populated });
  emitToBranch(branch._id, 'table:updated', { table: chosenTable });

  res.status(201).json({
    success: true,
    data: {
      message: `Simulated customer order ${order.orderNo} at Table ${chosenTable.name}`,
      order: populated,
    },
  });
});

export const listAllRestaurants = asyncHandler(async (req, res) => {
  await withoutTenantScope(async () => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const search = String(req.query.search || '').trim();
    const statusFilter = String(req.query.status || '').trim();
    const planFilter = String(req.query.plan || '').trim();
    const cityFilter = String(req.query.city || '').trim();
    const dueSoon = req.query.dueSoon === 'true';
    const trialEnding = req.query.trialEnding === 'true';
    const sortBy = req.query.sortBy || 'createdAt';
    const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

    const query = { isDeleted: { $ne: true } };
    if (statusFilter) query.status = statusFilter;
    if (planFilter) query.planCode = planFilter;
    if (cityFilter) query.city = new RegExp(cityFilter, 'i');
    if (search) {
      query.$or = [
        { name: new RegExp(search, 'i') },
        { slug: new RegExp(search, 'i') },
        { city: new RegExp(search, 'i') },
        { 'ownerContact.name': new RegExp(search, 'i') },
        { 'ownerContact.email': new RegExp(search, 'i') },
      ];
    }

    const now = new Date();
    if (dueSoon) {
      const in7Days = new Date(Date.now() + 7 * 86400000);
      query.currentPeriodEnd = { $gte: now, $lte: in7Days };
    }
    if (trialEnding) {
      const in7Days = new Date(Date.now() + 7 * 86400000);
      query.status = 'TRIAL';
      query.trialEndsAt = { $gte: now, $lte: in7Days };
    }

    const [restaurants, total] = await Promise.all([
      Restaurant.find(query)
        .sort({ [sortBy]: sortOrder })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Restaurant.countDocuments(query),
    ]);

    const rIds = restaurants.map((r) => r._id);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);

    const [branches, staffCounts, tableCounts, orders30d] = await Promise.all([
      Branch.find({ restaurantId: { $in: rIds } }).lean(),
      User.aggregate([
        { $match: { restaurantId: { $in: rIds }, isActive: true } },
        { $group: { _id: '$restaurantId', count: { $sum: 1 } } },
      ]),
      Table.aggregate([
        { $match: { restaurantId: { $in: rIds } } },
        { $group: { _id: '$restaurantId', count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        {
          $match: {
            restaurantId: { $in: rIds },
            createdAt: { $gte: thirtyDaysAgo },
            status: { $nin: ['CANCELLED', 'REJECTED'] },
          },
        },
        {
          $group: {
            _id: '$restaurantId',
            ordersCount: { $sum: 1 },
            revenue30d: { $sum: '$total' },
            lastOrderAt: { $max: '$createdAt' },
          },
        },
      ]),
    ]);

    const staffMap = new Map(staffCounts.map((s) => [String(s._id), s.count]));
    const tableMap = new Map(tableCounts.map((t) => [String(t._id), t.count]));
    const orderMap = new Map(orders30d.map((o) => [String(o._id), o]));

    const enriched = restaurants.map((r) => {
      const rBranches = branches.filter((b) => String(b.restaurantId) === String(r._id));
      const ordStat = orderMap.get(String(r._id)) || {};
      const dueInDays = r.currentPeriodEnd
        ? Math.ceil((new Date(r.currentPeriodEnd) - Date.now()) / 86400000)
        : null;

      return {
        ...r,
        branchesCount: rBranches.length,
        staffCount: staffMap.get(String(r._id)) || 0,
        tablesCount: tableMap.get(String(r._id)) || 0,
        ordersLast30Days: ordStat.ordersCount || 0,
        revenueLast30Days: ordStat.revenue30d || 0,
        lastActivityAt: ordStat.lastOrderAt || r.updatedAt,
        dueInDays,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        restaurants: enriched,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  });
});

// Super Admin creates a complete Hotel/Restaurant with dedicated login username/email & password,
// optional package/allowedScreens, optional initial menu items, tables, and initial staff accounts
export const createRestaurantWithAdmin = asyncHandler(async (req, res, next) => {
  const {
    restaurantName,
    slug,
    ownerName,
    ownerEmail,
    ownerPassword,
    ownerPhone = '',
    gstin = '',
    fssai = '',
    address = '',
    city = '',
    planCode = 'GROWTH',
    trialDays = 14,
    branchName,
    menuTemplate = 'CAFE',
    seedSampleTable = true,
    tablesCount = 1,
    allowedScreens,
    initialMenuItems = [],
    initialStaff = [],
  } = req.body;

  if (!restaurantName || !ownerEmail) {
    return next(new ApiError(400, 'restaurantName and ownerEmail are required.'));
  }

  await withoutTenantScope(async () => {
    const normalizedEmail = String(ownerEmail).trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return next(new ApiError(409, 'A user with this login email/username already exists.'));
    }

    const cleanSlug =
      String(slug || restaurantName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `hotel-${nanoid(5).toLowerCase()}`;

    const slugTaken = await Restaurant.findOne({ slug: cleanSlug });
    const finalSlug = slugTaken ? `${cleanSlug}-${nanoid(4).toLowerCase()}` : cleanSlug;

    const normalizedPlanCode = String(planCode || 'GROWTH').toUpperCase();
    const planDoc = await Plan.findOne({ code: normalizedPlanCode }).lean();
    const hotelAllowedScreens = Array.isArray(allowedScreens) && allowedScreens.length > 0
      ? allowedScreens
      : Array.isArray(planDoc?.allowedScreens) && planDoc.allowedScreens.length > 0
      ? planDoc.allowedScreens
      : ALL_SCREENS.map((s) => s.key);

    const trialEndsAt = new Date(Date.now() + Math.max(0, Number(trialDays ?? 14)) * 86400000);
    const currentPeriodEnd = new Date(trialEndsAt.getTime() + 30 * 86400000);

    const restaurant = await Restaurant.create({
      name: String(restaurantName).trim(),
      slug: finalSlug,
      status: Number(trialDays ?? 14) > 0 ? 'TRIAL' : 'ACTIVE',
      planId: planDoc?._id || null,
      planCode: normalizedPlanCode,
      allowedScreens: hotelAllowedScreens,
      trialEndsAt,
      currentPeriodEnd,
      gstin: String(gstin || '').trim(),
      fssai: String(fssai || '').trim(),
      address: String(address || '').trim(),
      city: String(city || '').trim(),
      ...(planDoc?.limits ? { limits: planDoc.limits } : {}),
      ...(planDoc?.featureFlags ? { featureFlags: planDoc.featureFlags } : {}),
      ownerContact: {
        name: String(ownerName || 'Hotel Owner').trim(),
        email: normalizedEmail,
        phone: String(ownerPhone || '').trim(),
      },
      createdBy: req.user?.email || 'SYSTEM',
    });

    const branch = await Branch.create({
      restaurantId: restaurant._id,
      name: String(branchName || `${restaurant.name} Main`).trim(),
      slug: `${finalSlug}-main`,
      address: restaurant.address,
      isActive: true,
    });

    const finalAdminPassword =
      ownerPassword && String(ownerPassword).trim().length >= 6
        ? String(ownerPassword).trim()
        : `Aw@${crypto.randomBytes(4).toString('hex')}!`;
    const passwordHash = await bcrypt.hash(finalAdminPassword, 10);

    const adminUser = await User.create({
      restaurantId: restaurant._id,
      branchId: branch._id,
      name: String(ownerName || 'Hotel Admin').trim(),
      email: normalizedEmail,
      phone: String(ownerPhone || '').trim(),
      passwordHash,
      role: 'admin',
      allowedScreens: hotelAllowedScreens,
      isActive: true,
    });

    if (menuTemplate && menuTemplate !== 'NONE') {
      await seedStarterMenuForBranch({
        restaurantId: restaurant._id,
        branchId: branch._id,
        templateKey: menuTemplate,
      });
    }

    // Add rich custom menu items entered on the Create Hotel page by Super Admin
    if (Array.isArray(initialMenuItems) && initialMenuItems.length > 0) {
      const catCache = new Map();
      const existingCats = await Category.find({ restaurantId: restaurant._id, branchId: branch._id });
      for (const c of existingCats) {
        catCache.set(c.name.en.toLowerCase(), c);
      }

      const getOrCreateCategory = async (catNameRaw, station = 'KITCHEN') => {
        const cleanCat = String(catNameRaw || 'Chef Specials').trim();
        const key = cleanCat.toLowerCase();
        if (catCache.has(key)) return catCache.get(key);
        const createdCat = await Category.create({
          restaurantId: restaurant._id,
          branchId: branch._id,
          name: { en: cleanCat, hi: '', gu: '' },
          station: ['KITCHEN', 'BAR', 'PASTRY'].includes(station) ? station : 'KITCHEN',
          sortOrder: catCache.size + 1,
          isActive: true,
        });
        catCache.set(key, createdCat);
        return createdCat;
      };

      for (const item of initialMenuItems) {
        if (!item?.name || Number(item?.price) < 0) continue;
        const targetCat = await getOrCreateCategory(item.categoryName, item.station);
        const parsedIngredients = Array.isArray(item.ingredientsList)
          ? item.ingredientsList.map((x) => String(x).trim()).filter(Boolean)
          : String(item.ingredientsText || '')
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean);
        const parsedAllergens = Array.isArray(item.allergens)
          ? item.allergens.map((x) => String(x).trim()).filter(Boolean)
          : String(item.allergensText || '')
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean);

        await MenuItem.create({
          restaurantId: restaurant._id,
          branchId: branch._id,
          categoryId: targetCat._id,
          name: {
            en: String(item.name).trim(),
            hi: String(item.nameHi || '').trim(),
            gu: String(item.nameGu || '').trim(),
          },
          description: {
            en: String(item.description || '').trim(),
            hi: '',
            gu: '',
          },
          price: Number(item.price || 0),
          image: String(item.image || '').trim(),
          isVeg: item.isVeg !== false,
          isVegan: Boolean(item.isVegan),
          isJain: Boolean(item.isJain),
          isBestseller: Boolean(item.isBestseller),
          spiceLevel: Math.min(3, Math.max(0, Number(item.spiceLevel || 0))),
          sweetLevel: Math.min(3, Math.max(0, Number(item.sweetLevel || 0))),
          calories: Math.max(0, Number(item.calories || 0)),
          servingSize: String(item.servingSize || '').trim(),
          chefNote: String(item.chefNote || '').trim(),
          ingredientsList: parsedIngredients,
          allergens: parsedAllergens,
          prepTimeMin: Math.max(1, Number(item.prepTimeMin || 12)),
          variants: Array.isArray(item.variants)
            ? item.variants.filter((v) => v?.name).map((v) => ({ name: String(v.name).trim(), price: Number(v.price || 0) }))
            : [],
          addons: Array.isArray(item.addons)
            ? item.addons.filter((a) => a?.name).map((a) => ({ name: String(a.name).trim(), price: Number(a.price || 0) }))
            : [],
          isAvailable: true,
        });
      }
    }

    // Create tables (at least T1 if seedSampleTable is true, or N tables)
    const countToCreate = seedSampleTable ? Math.max(1, Number(tablesCount || 1)) : Number(tablesCount || 0);
    for (let i = 1; i <= countToCreate; i++) {
      await Table.create({
        restaurantId: restaurant._id,
        branchId: branch._id,
        name: `T${i}`,
        seats: 4,
        shape: 'SQUARE',
        x: ((i - 1) % 5) * 18 + 10,
        y: Math.floor((i - 1) / 5) * 22 + 15,
        qrToken: signTableToken(),
        isActive: true,
      });
    }

    // Create additional staff accounts with custom credentials & screen permissions
    const createdStaffCredentials = [];
    if (Array.isArray(initialStaff) && initialStaff.length > 0) {
      for (const st of initialStaff) {
        if (!st?.name || !st?.email) continue;
        const stEmail = String(st.email).trim().toLowerCase();
        const exists = await User.findOne({ email: stEmail });
        if (exists) continue;
        const stRole = ['admin', 'waiter', 'kitchen', 'cashier'].includes(st.role) ? st.role : 'waiter';
        const stPass = st.password && String(st.password).trim().length >= 6
          ? String(st.password).trim()
          : `Staff@${crypto.randomBytes(3).toString('hex')}!`;
        const stHash = await bcrypt.hash(stPass, 10);
        const stScreens = Array.isArray(st.allowedScreens) && st.allowedScreens.length > 0
          ? st.allowedScreens.filter((sc) => hotelAllowedScreens.includes(sc))
          : (ROLE_DEFAULT_SCREENS[stRole] || ['waiter']).filter((sc) => hotelAllowedScreens.includes(sc));

        await User.create({
          restaurantId: restaurant._id,
          branchId: branch._id,
          name: String(st.name).trim(),
          email: stEmail,
          passwordHash: stHash,
          role: stRole,
          allowedScreens: stScreens,
          isActive: true,
        });
        createdStaffCredentials.push({
          name: String(st.name).trim(),
          email: stEmail,
          password: stPass,
          role: stRole,
          allowedScreens: stScreens,
        });
      }
    }

    await sendPlatformEmail({
      to: normalizedEmail,
      subject: `Welcome to Aapka Waiter — ${restaurant.name}`,
      text: `Your hotel "${restaurant.name}" is live on Aapka Waiter. Admin Login: ${normalizedEmail} | Password: ${finalAdminPassword}`,
    });

    await logSuperAction(
      req,
      'RESTAURANT_CREATED',
      restaurant._id,
      null,
      { name: restaurant.name, slug: restaurant.slug, status: restaurant.status, planCode: restaurant.planCode },
      `Onboarded ${restaurant.name} with dedicated credentials`
    );

    emitStatusChange(restaurant);

    res.status(201).json({
      success: true,
      data: {
        restaurant,
        branch,
        admin: {
          id: adminUser._id,
          name: adminUser.name,
          email: adminUser.email,
          password: finalAdminPassword,
          temporaryPassword: finalAdminPassword,
          allowedScreens: adminUser.allowedScreens,
        },
        staffCredentials: createdStaffCredentials,
      },
    });
  });
});

// Create a new user account with username/email, password & screen permissions for a specific hotel
export const createHotelUserWithPermissions = asyncHandler(async (req, res, next) => {
  const restaurantId = req.params.id;
  const { name, email, password, role = 'waiter', phone = '', allowedScreens = [] } = req.body;

  if (!name || !email) {
    return next(new ApiError(400, 'name and email are required.'));
  }

  await withoutTenantScope(async () => {
    const rest = await Restaurant.findById(restaurantId).lean();
    if (!rest) return next(new ApiError(404, 'Restaurant not found.'));

    const branch = await Branch.findOne({ restaurantId: rest._id }).lean();
    const normalizedEmail = String(email).trim().toLowerCase();
    const dup = await User.findOne({ email: normalizedEmail });
    if (dup) return next(new ApiError(409, 'Email/username already in use.'));

    const validRole = ['admin', 'waiter', 'kitchen', 'cashier'].includes(role) ? role : 'waiter';
    const rawPass = password && String(password).trim().length >= 6
      ? String(password).trim()
      : `User@${crypto.randomBytes(4).toString('hex')}!`;
    const passwordHash = await bcrypt.hash(rawPass, 10);

    const screensToSet = Array.isArray(allowedScreens) && allowedScreens.length > 0
      ? allowedScreens
      : ROLE_DEFAULT_SCREENS[validRole] || ['waiter'];

    const created = await User.create({
      restaurantId: rest._id,
      branchId: branch?._id || null,
      name: String(name).trim(),
      email: normalizedEmail,
      phone: String(phone || '').trim(),
      passwordHash,
      role: validRole,
      allowedScreens: screensToSet,
      isActive: true,
    });

    await logSuperAction(
      req,
      'HOTEL_USER_CREATED',
      rest._id,
      null,
      { userId: created._id, email: created.email, role: created.role, allowedScreens: screensToSet },
      `Created user ${created.email} with screens [${screensToSet.join(', ')}]`
    );

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: created._id,
          name: created.name,
          email: created.email,
          role: created.role,
          allowedScreens: created.allowedScreens,
          password: rawPass,
        },
      },
    });
  });
});

// Update credentials (name, email/username, phone, password), role, active status, or screen permissions for any user inside a hotel
export const updateHotelUserPermissions = asyncHandler(async (req, res, next) => {
  const { id: restaurantId, userId } = req.params;
  const { name, email, phone, allowedScreens, role, isActive, newPassword } = req.body;

  await withoutTenantScope(async () => {
    const user = await User.findOne({ _id: userId, restaurantId }).select('+passwordHash');
    if (!user) return next(new ApiError(404, 'Hotel user not found.'));

    const before = {
      name: user.name,
      email: user.email,
      role: user.role,
      allowedScreens: user.allowedScreens,
      isActive: user.isActive,
    };

    if (name && String(name).trim()) {
      user.name = String(name).trim();
    }
    if (email && String(email).trim()) {
      const normalizedEmail = String(email).trim().toLowerCase();
      if (normalizedEmail !== user.email) {
        const dup = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
        if (dup) return next(new ApiError(409, 'Another user already uses this email/username.'));
        user.email = normalizedEmail;
      }
    }
    if (phone !== undefined) {
      user.phone = String(phone).trim();
    }
    if (role && ['admin', 'waiter', 'kitchen', 'cashier'].includes(role)) {
      user.role = role;
    }
    if (Array.isArray(allowedScreens)) {
      user.allowedScreens = allowedScreens;
    }
    if (typeof isActive === 'boolean') {
      user.isActive = isActive;
    }
    if (newPassword && String(newPassword).trim().length >= 6) {
      user.passwordHash = await bcrypt.hash(String(newPassword).trim(), 10);
    }

    await user.save();

    await logSuperAction(
      req,
      'HOTEL_USER_UPDATED',
      restaurantId,
      before,
      { name: user.name, email: user.email, role: user.role, allowedScreens: user.allowedScreens, isActive: user.isActive },
      `Updated user ${user.email}`
    );

    res.status(200).json({
      success: true,
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          allowedScreens: user.allowedScreens,
          isActive: user.isActive,
        },
      },
    });
  });
});

export const deleteHotelUser = asyncHandler(async (req, res, next) => {
  const { id: restaurantId, userId } = req.params;
  await withoutTenantScope(async () => {
    const user = await User.findOne({ _id: userId, restaurantId });
    if (!user) return next(new ApiError(404, 'Hotel user not found.'));
    await User.deleteOne({ _id: user._id });
    await logSuperAction(req, 'HOTEL_USER_DELETED', restaurantId, { email: user.email, role: user.role }, null, `Deleted user ${user.email}`);
    res.status(200).json({ success: true, data: { message: `Deleted user ${user.email}` } });
  });
});

// Super Admin Menu Item CRUD for any hotel
export const createHotelMenuItemBySuper = asyncHandler(async (req, res, next) => {
  const restaurantId = req.params.id;
  const {
    name,
    nameHi = '',
    nameGu = '',
    description = '',
    price,
    image = '',
    categoryName = 'Chef Specials',
    station = 'KITCHEN',
    isVeg = true,
    isVegan = false,
    isJain = false,
    isBestseller = false,
    spiceLevel = 0,
    sweetLevel = 0,
    calories = 0,
    servingSize = '',
    chefNote = '',
    ingredientsList = [],
    allergens = [],
    prepTimeMin = 12,
    variants = [],
    addons = [],
  } = req.body;

  if (!name || price === undefined) {
    return next(new ApiError(400, 'Dish name and price are required.'));
  }

  await withoutTenantScope(async () => {
    const rest = await Restaurant.findById(restaurantId).lean();
    if (!rest) return next(new ApiError(404, 'Restaurant not found.'));
    const branch = await Branch.findOne({ restaurantId: rest._id }).lean();
    if (!branch) return next(new ApiError(404, 'No branch found for this restaurant.'));

    const cleanCat = String(categoryName || 'Chef Specials').trim();
    let category = await Category.findOne({
      restaurantId: rest._id,
      branchId: branch._id,
      'name.en': new RegExp(`^${cleanCat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    });
    if (!category) {
      const catCount = await Category.countDocuments({ restaurantId: rest._id, branchId: branch._id });
      category = await Category.create({
        restaurantId: rest._id,
        branchId: branch._id,
        name: { en: cleanCat, hi: '', gu: '' },
        station: ['KITCHEN', 'BAR', 'PASTRY'].includes(station) ? station : 'KITCHEN',
        sortOrder: catCount + 1,
        isActive: true,
      });
    }

    const parsedIngredients = Array.isArray(ingredientsList)
      ? ingredientsList.map((x) => String(x).trim()).filter(Boolean)
      : String(ingredientsList || '').split(',').map((x) => x.trim()).filter(Boolean);
    const parsedAllergens = Array.isArray(allergens)
      ? allergens.map((x) => String(x).trim()).filter(Boolean)
      : String(allergens || '').split(',').map((x) => x.trim()).filter(Boolean);

    const item = await MenuItem.create({
      restaurantId: rest._id,
      branchId: branch._id,
      categoryId: category._id,
      name: { en: String(name).trim(), hi: String(nameHi).trim(), gu: String(nameGu).trim() },
      description: { en: String(description).trim(), hi: '', gu: '' },
      price: Number(price),
      image: String(image).trim(),
      isVeg: Boolean(isVeg),
      isVegan: Boolean(isVegan),
      isJain: Boolean(isJain),
      isBestseller: Boolean(isBestseller),
      spiceLevel: Math.min(3, Math.max(0, Number(spiceLevel || 0))),
      sweetLevel: Math.min(3, Math.max(0, Number(sweetLevel || 0))),
      calories: Math.max(0, Number(calories || 0)),
      servingSize: String(servingSize).trim(),
      chefNote: String(chefNote).trim(),
      ingredientsList: parsedIngredients,
      allergens: parsedAllergens,
      prepTimeMin: Math.max(1, Number(prepTimeMin || 12)),
      variants: Array.isArray(variants) ? variants.filter((v) => v?.name) : [],
      addons: Array.isArray(addons) ? addons.filter((a) => a?.name) : [],
      isAvailable: true,
    });

    await logSuperAction(req, 'SUPER_MENU_ITEM_CREATED', rest._id, null, { itemId: item._id, name: item.name.en }, `Added dish ${item.name.en}`);
    res.status(201).json({ success: true, data: { item } });
  });
});

export const updateHotelMenuItemBySuper = asyncHandler(async (req, res, next) => {
  const { id: restaurantId, itemId } = req.params;
  await withoutTenantScope(async () => {
    const item = await MenuItem.findOne({ _id: itemId, restaurantId });
    if (!item) return next(new ApiError(404, 'Menu item not found.'));

    const b = req.body;
    if (b.name !== undefined) {
      item.name = typeof b.name === 'object' ? { ...item.name, ...b.name } : { ...item.name, en: String(b.name).trim() };
    }
    if (b.description !== undefined) {
      item.description = typeof b.description === 'object' ? { ...item.description, ...b.description } : { ...item.description, en: String(b.description).trim() };
    }
    if (b.price !== undefined) item.price = Number(b.price);
    if (b.image !== undefined) item.image = String(b.image).trim();
    if (b.isVeg !== undefined) item.isVeg = Boolean(b.isVeg);
    if (b.isVegan !== undefined) item.isVegan = Boolean(b.isVegan);
    if (b.isJain !== undefined) item.isJain = Boolean(b.isJain);
    if (b.isBestseller !== undefined) item.isBestseller = Boolean(b.isBestseller);
    if (b.isAvailable !== undefined) item.isAvailable = Boolean(b.isAvailable);
    if (b.spiceLevel !== undefined) item.spiceLevel = Math.min(3, Math.max(0, Number(b.spiceLevel)));
    if (b.sweetLevel !== undefined) item.sweetLevel = Math.min(3, Math.max(0, Number(b.sweetLevel)));
    if (b.calories !== undefined) item.calories = Math.max(0, Number(b.calories));
    if (b.servingSize !== undefined) item.servingSize = String(b.servingSize).trim();
    if (b.chefNote !== undefined) item.chefNote = String(b.chefNote).trim();
    if (b.prepTimeMin !== undefined) item.prepTimeMin = Math.max(1, Number(b.prepTimeMin));
    if (b.ingredientsList !== undefined) {
      item.ingredientsList = Array.isArray(b.ingredientsList)
        ? b.ingredientsList.map((x) => String(x).trim()).filter(Boolean)
        : String(b.ingredientsList).split(',').map((x) => x.trim()).filter(Boolean);
    }
    if (b.allergens !== undefined) {
      item.allergens = Array.isArray(b.allergens)
        ? b.allergens.map((x) => String(x).trim()).filter(Boolean)
        : String(b.allergens).split(',').map((x) => x.trim()).filter(Boolean);
    }
    if (Array.isArray(b.variants)) item.variants = b.variants.filter((v) => v?.name);
    if (Array.isArray(b.addons)) item.addons = b.addons.filter((a) => a?.name);

    await item.save();
    await logSuperAction(req, 'SUPER_MENU_ITEM_UPDATED', restaurantId, null, { itemId: item._id, name: item.name.en }, `Updated dish ${item.name.en}`);
    res.status(200).json({ success: true, data: { item } });
  });
});

export const deleteHotelMenuItemBySuper = asyncHandler(async (req, res, next) => {
  const { id: restaurantId, itemId } = req.params;
  await withoutTenantScope(async () => {
    const item = await MenuItem.findOne({ _id: itemId, restaurantId });
    if (!item) return next(new ApiError(404, 'Menu item not found.'));
    await MenuItem.deleteOne({ _id: item._id });
    await logSuperAction(req, 'SUPER_MENU_ITEM_DELETED', restaurantId, { name: item.name.en }, null, `Deleted dish ${item.name.en}`);
    res.status(200).json({ success: true, data: { message: 'Dish deleted' } });
  });
});

// Super Admin Table CRUD for any hotel
export const createHotelTableBySuper = asyncHandler(async (req, res, next) => {
  const restaurantId = req.params.id;
  const { name, seats = 4, section = 'Main Hall', shape = 'SQUARE' } = req.body;
  if (!name) return next(new ApiError(400, 'Table name is required.'));

  await withoutTenantScope(async () => {
    const branch = await Branch.findOne({ restaurantId }).lean();
    if (!branch) return next(new ApiError(404, 'Branch not found.'));
    const table = await Table.create({
      restaurantId,
      branchId: branch._id,
      name: String(name).trim(),
      seats: Math.max(1, Number(seats || 4)),
      section: String(section || 'Main Hall').trim(),
      shape: ['SQUARE', 'ROUND', 'RECTANGLE'].includes(shape) ? shape : 'SQUARE',
      qrToken: signTableToken(),
      isActive: true,
    });
    await logSuperAction(req, 'SUPER_TABLE_CREATED', restaurantId, null, { tableId: table._id, name: table.name }, `Added table ${table.name}`);
    res.status(201).json({ success: true, data: { table } });
  });
});

export const updateHotelTableBySuper = asyncHandler(async (req, res, next) => {
  const { id: restaurantId, tableId } = req.params;
  await withoutTenantScope(async () => {
    const table = await Table.findOne({ _id: tableId, restaurantId });
    if (!table) return next(new ApiError(404, 'Table not found.'));
    if (req.body.name !== undefined) table.name = String(req.body.name).trim();
    if (req.body.seats !== undefined) table.seats = Math.max(1, Number(req.body.seats));
    if (req.body.section !== undefined) table.section = String(req.body.section).trim();
    if (req.body.isActive !== undefined) table.isActive = Boolean(req.body.isActive);
    await table.save();
    res.status(200).json({ success: true, data: { table } });
  });
});

export const deleteHotelTableBySuper = asyncHandler(async (req, res, next) => {
  const { id: restaurantId, tableId } = req.params;
  await withoutTenantScope(async () => {
    const table = await Table.findOne({ _id: tableId, restaurantId });
    if (!table) return next(new ApiError(404, 'Table not found.'));
    await Table.deleteOne({ _id: table._id });
    res.status(200).json({ success: true, data: { message: 'Table deleted' } });
  });
});

export const uploadDishImageBySuper = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new ApiError(400, 'Please upload a JPG, PNG, or WEBP image file.'));
  }
  const url = `/uploads/${req.file.filename}`;
  res.status(201).json({ success: true, data: { url } });
});

// Comprehensive Hotel Details for Super Admin Modal & Inspector
export const getRestaurantDetail = asyncHandler(async (req, res, next) => {
  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id).lean();
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      branches,
      staff,
      tables,
      categories,
      menuItems,
      recentOrders,
      recentPayments,
      invoices,
      subscription,
      customersCount,
      couponsCount,
      openTicketsCount,
      orderAgg,
      paymentAgg,
      todayOrdersCount,
      monthOrdersCount,
      recentAudits,
    ] = await Promise.all([
      Branch.find({ restaurantId: restaurant._id }).lean(),
      User.find({ restaurantId: restaurant._id })
        .select('name email phone role allowedScreens isActive assignedTables createdAt')
        .sort({ createdAt: 1 })
        .lean(),
      Table.find({ restaurantId: restaurant._id }).sort({ name: 1 }).lean(),
      Category.find({ restaurantId: restaurant._id }).sort({ sortOrder: 1 }).lean(),
      MenuItem.find({ restaurantId: restaurant._id })
        .populate('categoryId', 'name')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Order.find({ restaurantId: restaurant._id })
        .populate('tableId', 'name section')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      Payment.find({ restaurantId: restaurant._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      PlatformInvoice.find({ restaurantId: restaurant._id })
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
      Subscription.findOne({ restaurantId: restaurant._id }).sort({ createdAt: -1 }).lean(),
      Customer.countDocuments({ restaurantId: restaurant._id }),
      Coupon.countDocuments({ restaurantId: restaurant._id }),
      SupportTicket.countDocuments({ restaurantId: restaurant._id, status: { $in: ['OPEN', 'IN_PROGRESS'] } }),
      Order.aggregate([
        { $match: { restaurantId: restaurant._id, status: { $nin: ['CANCELLED', 'REJECTED'] } } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            grossOrderValue: { $sum: '$total' },
            lastOrderAt: { $max: '$createdAt' },
          },
        },
      ]),
      Payment.aggregate([
        { $match: { restaurantId: restaurant._id, status: 'COMPLETED' } },
        {
          $group: {
            _id: null,
            totalCollected: { $sum: '$amount' },
            totalTips: { $sum: '$tipAmount' },
            count: { $sum: 1 },
          },
        },
      ]),
      Order.countDocuments({ restaurantId: restaurant._id, createdAt: { $gte: todayStart } }),
      Order.countDocuments({ restaurantId: restaurant._id, createdAt: { $gte: monthStart } }),
      SuperAdminAuditLog.find({ targetRestaurantId: restaurant._id })
        .sort({ timestamp: -1 })
        .limit(15)
        .lean(),
    ]);

    const orderTotals = orderAgg[0] || { totalOrders: 0, grossOrderValue: 0, lastOrderAt: null };
    const paymentTotals = paymentAgg[0] || { totalCollected: 0, totalTips: 0, count: 0 };

    res.status(200).json({
      success: true,
      data: {
        restaurant,
        subscription,
        branches,
        staff,
        tables,
        categories,
        menuItems,
        recentOrders,
        recentPayments,
        invoices,
        usage: {
          branches: branches.length,
          staff: staff.length,
          tables: tables.length,
          activeTables: tables.filter((t) => t.status && t.status !== 'EMPTY').length,
          categories: categories.length,
          menuItems: menuItems.length,
          customers: customersCount,
          coupons: couponsCount,
          openTickets: openTicketsCount,
        },
        financials: {
          todayOrders: todayOrdersCount,
          monthOrders: monthOrdersCount,
          totalOrders: orderTotals.totalOrders,
          grossOrderValue: orderTotals.grossOrderValue,
          totalCollected: paymentTotals.totalCollected,
          totalTips: paymentTotals.totalTips,
          completedPaymentsCount: paymentTotals.count,
          lastOrderAt: orderTotals.lastOrderAt,
        },
        recentAudits,
      },
    });
  });
});

export const updateRestaurantConfig = asyncHandler(async (req, res, next) => {
  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const before = {
      name: restaurant.name,
      planCode: restaurant.planCode,
      allowedScreens: restaurant.allowedScreens,
      limits: restaurant.limits,
      featureFlags: restaurant.featureFlags,
      notes: restaurant.notes,
    };

    const allowedFields = [
      'name',
      'gstin',
      'fssai',
      'address',
      'city',
      'planCode',
      'allowedScreens',
      'limits',
      'featureFlags',
      'notes',
      'ownerContact',
    ];

    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        if (key === 'limits' || key === 'featureFlags' || key === 'ownerContact') {
          restaurant[key] = { ...(restaurant[key] || {}), ...req.body[key] };
        } else {
          restaurant[key] = req.body[key];
        }
      }
    }

    await restaurant.save();
    invalidateRestaurantStatusCache(restaurant._id);

    await logSuperAction(
      req,
      'RESTAURANT_UPDATED',
      restaurant._id,
      before,
      {
        name: restaurant.name,
        planCode: restaurant.planCode,
        allowedScreens: restaurant.allowedScreens,
        limits: restaurant.limits,
        featureFlags: restaurant.featureFlags,
      },
      req.body.note || 'Updated restaurant configuration'
    );

    res.status(200).json({ success: true, data: { restaurant } });
  });
});

export const suspendRestaurant = asyncHandler(async (req, res, next) => {
  const reason = requireReason(req.body?.reason, 'suspend a restaurant');

  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const before = { status: restaurant.status, suspendedReason: restaurant.suspendedReason };
    restaurant.status = 'SUSPENDED';
    restaurant.suspendedAt = new Date();
    restaurant.suspendedReason = reason;
    restaurant.suspendedBy = req.user?.email || 'SUPERADMIN';
    await restaurant.save();

    await logSuperAction(
      req,
      'RESTAURANT_SUSPENDED',
      restaurant._id,
      before,
      { status: 'SUSPENDED', suspendedReason: reason },
      reason
    );

    emitStatusChange(restaurant);
    res.status(200).json({ success: true, data: { restaurant } });
  });
});

export const reactivateRestaurant = asyncHandler(async (req, res, next) => {
  const note = requireReason(req.body?.note || req.body?.reason, 'reactivate a restaurant');

  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const before = { status: restaurant.status, suspendedReason: restaurant.suspendedReason };
    restaurant.status = 'ACTIVE';
    restaurant.suspendedAt = null;
    restaurant.suspendedReason = '';
    restaurant.suspendedBy = '';
    await restaurant.save();

    await logSuperAction(
      req,
      'RESTAURANT_REACTIVATED',
      restaurant._id,
      before,
      { status: 'ACTIVE' },
      note
    );

    emitStatusChange(restaurant);
    res.status(200).json({ success: true, data: { restaurant } });
  });
});

export const pauseRestaurant = asyncHandler(async (req, res, next) => {
  const reason = requireReason(req.body?.reason, 'pause a restaurant');

  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const before = { status: restaurant.status };
    restaurant.status = 'SUSPENDED';
    restaurant.suspendedAt = new Date();
    restaurant.suspendedReason = `Paused: ${reason}`;
    restaurant.suspendedBy = req.user?.email || 'SUPERADMIN';
    await restaurant.save();

    await logSuperAction(req, 'RESTAURANT_PAUSED', restaurant._id, before, { status: 'SUSPENDED' }, reason);
    emitStatusChange(restaurant);
    res.status(200).json({ success: true, data: { restaurant } });
  });
});

export const cancelRestaurant = asyncHandler(async (req, res, next) => {
  const reason = requireReason(req.body?.reason, 'cancel a restaurant');

  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const before = { status: restaurant.status };
    restaurant.status = 'CANCELLED';
    restaurant.suspendedAt = new Date();
    restaurant.suspendedReason = reason;
    restaurant.suspendedBy = req.user?.email || 'SUPERADMIN';
    await restaurant.save();

    await logSuperAction(req, 'RESTAURANT_CANCELLED', restaurant._id, before, { status: 'CANCELLED' }, reason);
    emitStatusChange(restaurant);
    res.status(200).json({ success: true, data: { restaurant } });
  });
});

export const extendRestaurantTrial = asyncHandler(async (req, res, next) => {
  const days = Number(req.body?.days || 7);
  const reason = requireReason(req.body?.reason || req.body?.note, 'extend trial');

  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const base =
      restaurant.trialEndsAt && new Date(restaurant.trialEndsAt) > new Date()
        ? new Date(restaurant.trialEndsAt)
        : new Date();
    const nextTrialEnd = new Date(base.getTime() + days * 86400000);
    const before = { trialEndsAt: restaurant.trialEndsAt, status: restaurant.status };

    restaurant.trialEndsAt = nextTrialEnd;
    restaurant.status = 'TRIAL';
    await restaurant.save();

    await logSuperAction(
      req,
      'RESTAURANT_EXTEND_TRIAL',
      restaurant._id,
      before,
      { trialEndsAt: nextTrialEnd, days },
      reason
    );

    emitStatusChange(restaurant);
    res.status(200).json({ success: true, data: { restaurant } });
  });
});

export const extendRestaurantDueDate = asyncHandler(async (req, res, next) => {
  const days = Number(req.body?.days || 5);
  const note = requireReason(req.body?.note || req.body?.reason, 'extend due date');

  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const base =
      restaurant.currentPeriodEnd && new Date(restaurant.currentPeriodEnd) > new Date()
        ? new Date(restaurant.currentPeriodEnd)
        : new Date();
    const nextDue = new Date(base.getTime() + days * 86400000);
    const before = { currentPeriodEnd: restaurant.currentPeriodEnd, status: restaurant.status };

    restaurant.currentPeriodEnd = nextDue;
    if (restaurant.status === 'PAST_DUE') {
      restaurant.status = 'ACTIVE';
    }
    await restaurant.save();

    await logSuperAction(
      req,
      'RESTAURANT_EXTEND_DUE_DATE',
      restaurant._id,
      before,
      { currentPeriodEnd: nextDue, days },
      note
    );

    emitStatusChange(restaurant);
    res.status(200).json({ success: true, data: { restaurant } });
  });
});

export const resetRestaurantAdminPassword = asyncHandler(async (req, res, next) => {
  const reason = requireReason(req.body?.reason, 'reset admin password');

  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const adminUser = await User.findOne({ restaurantId: restaurant._id, role: 'admin' }).select(
      '+passwordHash'
    );
    if (!adminUser) return next(new ApiError(404, 'No admin user found for this restaurant.'));

    const newTempPass = `Reset@${crypto.randomBytes(4).toString('hex')}!`;
    adminUser.passwordHash = await bcrypt.hash(newTempPass, 10);
    await adminUser.save();

    await logSuperAction(
      req,
      'RESTAURANT_RESET_ADMIN_PASSWORD',
      restaurant._id,
      null,
      { adminEmail: adminUser.email },
      reason
    );

    res.status(200).json({
      success: true,
      data: {
        adminEmail: adminUser.email,
        temporaryPassword: newTempPass,
      },
    });
  });
});

export const resendRestaurantWelcome = asyncHandler(async (req, res, next) => {
  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const targetEmail = restaurant.ownerContact?.email;
    if (!targetEmail) return next(new ApiError(400, 'Owner email not set on restaurant.'));

    await sendPlatformEmail({
      to: targetEmail,
      subject: `Aapka Waiter Onboarding Details — ${restaurant.name}`,
      text: `Your hotel "${restaurant.name}" (${restaurant.slug}) is configured on Aapka Waiter.`,
    });

    await logSuperAction(
      req,
      'RESTAURANT_RESEND_WELCOME',
      restaurant._id,
      null,
      { to: targetEmail },
      'Resent welcome email'
    );
    res.status(200).json({ success: true, data: { message: `Welcome email sent to ${targetEmail}` } });
  });
});

export const softDeleteRestaurant = asyncHandler(async (req, res, next) => {
  const confirmSlug = String(req.body?.confirmSlug || '').trim();
  const reason = requireReason(req.body?.reason, 'delete a restaurant');

  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    if (confirmSlug !== restaurant.slug) {
      return next(new ApiError(400, `Type exact hotel slug "${restaurant.slug}" to confirm deletion.`));
    }

    const [branches, menuItems, orders] = await Promise.all([
      Branch.find({ restaurantId: restaurant._id }).lean(),
      MenuItem.find({ restaurantId: restaurant._id }).lean(),
      Order.find({ restaurantId: restaurant._id }).limit(500).lean(),
    ]);

    restaurant.isDeleted = true;
    restaurant.deletedAt = new Date();
    restaurant.status = 'CANCELLED';
    restaurant.exportSnapshot = {
      exportedAt: new Date(),
      branchesCount: branches.length,
      menuItemsCount: menuItems.length,
      ordersCount: orders.length,
      menuItems,
      orders,
    };
    await restaurant.save();

    await logSuperAction(
      req,
      'RESTAURANT_SOFT_DELETED',
      restaurant._id,
      { isDeleted: false },
      { isDeleted: true, deletedAt: restaurant.deletedAt },
      reason
    );

    emitStatusChange(restaurant);
    res.status(200).json({
      success: true,
      data: {
        message: `Restaurant "${restaurant.name}" soft-deleted with data export snapshot (eligible for permanent purge after 30 days).`,
      },
    });
  });
});

export const bulkHotelAction = asyncHandler(async (req, res, next) => {
  const { restaurantIds = [], action, days = 5, note = '' } = req.body;
  if (!Array.isArray(restaurantIds) || restaurantIds.length === 0) {
    return next(new ApiError(400, 'Select at least one restaurant.'));
  }

  await withoutTenantScope(async () => {
    const targets = await Restaurant.find({ _id: { $in: restaurantIds } });

    for (const r of targets) {
      if (action === 'SEND_REMINDER') {
        await sendPlatformEmail({
          to: r.ownerContact?.email,
          subject: `Subscription Reminder — ${r.name}`,
          text: note || `Reminder regarding your Aapka Waiter subscription for ${r.name}.`,
        });
      } else if (action === 'EXTEND_DUE_DATE') {
        const base =
          r.currentPeriodEnd && new Date(r.currentPeriodEnd) > new Date()
            ? new Date(r.currentPeriodEnd)
            : new Date();
        r.currentPeriodEnd = new Date(base.getTime() + Number(days) * 86400000);
        if (r.status === 'PAST_DUE') r.status = 'ACTIVE';
        await r.save();
        emitStatusChange(r);
      }
    }

    await logSuperAction(
      req,
      `RESTAURANT_BULK_${action || 'ACTION'}`,
      null,
      null,
      { count: targets.length, days },
      note || `Bulk ${action} on ${targets.length} hotel(s)`
    );

    res.status(200).json({
      success: true,
      data: { message: `Completed ${action} for ${targets.length} hotel(s).` },
    });
  });
});

export const toggleRestaurantStatus = asyncHandler(async (req, res, next) => {
  const { isActive } = req.body;
  await withoutTenantScope(async () => {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) return next(new ApiError(404, 'Restaurant not found.'));

    const nextActive = typeof isActive === 'boolean' ? isActive : false;
    restaurant.status = nextActive ? 'ACTIVE' : 'SUSPENDED';
    restaurant.suspendedAt = nextActive ? null : new Date();
    restaurant.suspendedReason = nextActive ? '' : req.body.reason || 'Suspended by superadmin';
    await restaurant.save();

    await Branch.updateMany({ restaurantId: restaurant._id }, { $set: { isActive: nextActive } });
    emitStatusChange(restaurant);

    res.status(200).json({
      success: true,
      data: {
        message: `Restaurant ${nextActive ? 'activated' : 'suspended'}.`,
        status: restaurant.status,
      },
    });
  });
});
