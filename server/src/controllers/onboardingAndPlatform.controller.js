import dns from 'node:dns/promises';
import { nanoid } from 'nanoid';
import {
  Announcement,
  Branch,
  Category,
  MenuItem,
  MenuTemplate,
  Order,
  PlatformInvoice,
  Restaurant,
  SupportTicket,
  Table,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { runWithTenant, withoutTenantScope } from '../context/tenantContext.js';
import { signTableToken } from '../utils/signTableToken.js';
import { logSuperAction } from '../services/superAudit.service.js';
import { sendPlatformEmail } from '../services/mail.service.js';
import { getIO } from '../sockets/index.js';

// Ensure 3 starter templates exist (Cafe, Indian Restaurant, Fast Food)
export const ensureStarterTemplatesSeeded = async () => {
  await withoutTenantScope(async () => {
    const count = await MenuTemplate.countDocuments();
    if (count > 0) return;

    await MenuTemplate.insertMany([
      {
        key: 'CAFE',
        name: 'Cafe',
        description: 'Specialty coffees, cold brews, sandwiches & cafe snacks',
        categories: [
          {
            nameEn: 'Coffee & Beverages',
            nameHi: 'कॉफ़ी और पेय',
            nameGu: 'કોફી અને પીણાં',
            station: 'BAR',
            items: [
              { nameEn: 'Cold Coffee', nameHi: 'कोल्ड कॉफ़ी', nameGu: 'કોલ્ડ કોફી', price: 160, isBestseller: true },
              { nameEn: 'Espresso', nameHi: 'एस्प्रेसो', nameGu: 'એસ્પ્રેસો', price: 120 },
            ],
          },
          {
            nameEn: 'Sandwiches & Bites',
            nameHi: 'सैंडविच और स्नैक्स',
            nameGu: 'સેન્ડવીચ અને નાસ્તો',
            station: 'KITCHEN',
            items: [
              { nameEn: 'Cheese Grilled Sandwich', nameHi: 'चीज़ ग्रिल्ड सैंडविच', nameGu: 'ચીઝ ગ્રીલ્ડ સેન્ડવીચ', price: 180, isBestseller: true },
            ],
          },
        ],
      },
      {
        key: 'INDIAN',
        name: 'Indian Restaurant',
        description: 'Tandoor starters, curries, biryanis & Indian breads',
        categories: [
          {
            nameEn: 'Tandoori Starters',
            nameHi: 'तंदूरी स्टार्टर्स',
            nameGu: 'તંદૂરી સ્ટાર્ટર્સ',
            station: 'KITCHEN',
            items: [
              { nameEn: 'Paneer Tikka Angara', nameHi: 'पनीर टिक्का अंगारा', nameGu: 'પનીર ટિક્કા અંગારા', price: 290, isBestseller: true },
            ],
          },
          {
            nameEn: 'Main Course',
            nameHi: 'मेन कोर्स',
            nameGu: 'મેઈન કોર્સ',
            station: 'KITCHEN',
            items: [
              { nameEn: 'Dal Makhani', nameHi: 'दाल मखनी', nameGu: 'દાળ મખની', price: 260, isBestseller: true },
              { nameEn: 'Butter Naan', nameHi: 'बटर नान', nameGu: 'બટર નાન', price: 60 },
            ],
          },
        ],
      },
      {
        key: 'FAST_FOOD',
        name: 'Fast Food',
        description: 'Burgers, fries, wraps, combos & quick coolers',
        categories: [
          {
            nameEn: 'Burgers & Wraps',
            nameHi: 'बर्गर्स और रैप्स',
            nameGu: 'બર્ગર્સ અને રેપ્સ',
            station: 'KITCHEN',
            items: [
              { nameEn: 'Aloo Tikki Burger', nameHi: 'आलू टिक्की बर्गर', nameGu: 'આલૂ ટિક્કી બર્ગર', price: 99, isBestseller: true },
              { nameEn: 'Crispy Fries', nameHi: 'क्रिस्पी फ्राइज़', nameGu: 'ક્રિસ્પી ફ્રાઈઝ', price: 119 },
            ],
          },
        ],
      },
    ]);
  });
};

// SUPERADMIN: List & edit menu templates
export const listMenuTemplates = asyncHandler(async (_req, res) => {
  await ensureStarterTemplatesSeeded();
  const templates = await withoutTenantScope(async () => MenuTemplate.find().lean());
  res.status(200).json({ success: true, data: { templates } });
});

export const updateMenuTemplate = asyncHandler(async (req, res, next) => {
  const tpl = await withoutTenantScope(async () => MenuTemplate.findById(req.params.id));
  if (!tpl) return next(new ApiError(404, 'Menu template not found.'));
  if (req.body.name) tpl.name = req.body.name;
  if (req.body.description !== undefined) tpl.description = req.body.description;
  if (Array.isArray(req.body.categories)) tpl.categories = req.body.categories;
  await tpl.save();
  await logSuperAction(req, 'MENU_TEMPLATE_UPDATED', null, null, { key: tpl.key }, 'Updated menu template');
  res.status(200).json({ success: true, data: { template: tpl } });
});

// HOTEL ADMIN ONBOARDING ENDPOINTS (/api/v1/admin/onboarding/*)
export const getOnboardingStatus = asyncHandler(async (req, res) => {
  const restaurantId = req.user.restaurantId;
  const branchId = req.user.branchId;

  await runWithTenant(restaurantId, async () => {
    const [rest, tablesCount, menuCount, staffCount] = await Promise.all([
      Restaurant.findById(restaurantId).lean(),
      Table.countDocuments({ branchId }),
      MenuItem.countDocuments({ branchId }),
      User.countDocuments({ restaurantId }),
    ]);

    const checklist = {
      brandingConfigured: Boolean(rest?.name && (rest?.logo || rest?.branding?.brandColor)),
      branchConfigured: Boolean(branchId),
      tablesCreated: tablesCount > 0,
      menuAdded: menuCount > 0,
      staffInvited: staffCount > 1,
    };

    res.status(200).json({
      success: true,
      data: {
        checklist,
        counts: { tablesCount, menuCount, staffCount },
        branding: rest?.branding || {},
        customDomain: rest?.customDomain || '',
        customDomainVerified: Boolean(rest?.customDomainVerified),
      },
    });
  });
});

export const updateHotelBranding = asyncHandler(async (req, res) => {
  const restaurantId = req.user.restaurantId;
  const { name, logo, brandColor, coverImage, welcomeText, socialLinks, theme, whiteLabel, customDomain } = req.body;

  await withoutTenantScope(async () => {
    const rest = await Restaurant.findById(restaurantId);
    if (name) rest.name = String(name).trim();
    if (logo !== undefined) rest.logo = logo;

    rest.branding = {
      ...(rest.branding || {}),
      ...(brandColor !== undefined ? { brandColor } : {}),
      ...(coverImage !== undefined ? { coverImage } : {}),
      ...(welcomeText !== undefined ? { welcomeText } : {}),
      ...(socialLinks !== undefined ? { socialLinks } : {}),
      ...(theme !== undefined ? { theme } : {}),
    };

    // Only superadmin can toggle whiteLabel
    if (whiteLabel !== undefined && req.user?.role === 'superadmin') {
      rest.whiteLabel = Boolean(whiteLabel);
    }

    if (customDomain !== undefined && rest.featureFlags?.customDomain) {
      rest.customDomain = String(customDomain).trim().toLowerCase();
      rest.customDomainVerified = false;
    }

    await rest.save();
    res.status(200).json({ success: true, data: { restaurant: rest } });
  });
});

export const bulkCreateOnboardingTables = asyncHandler(async (req, res, next) => {
  const count = Math.min(100, Math.max(1, Number(req.body?.count || 5)));
  const prefix = String(req.body?.prefix || 'T').trim();
  const seats = Math.max(1, Number(req.body?.seats || 4));
  const restaurantId = req.user.restaurantId;
  const branchId = req.user.branchId;

  await runWithTenant(restaurantId, async () => {
    const existing = await Table.find({ branchId }).select('name').lean();
    const existingNames = new Set(existing.map((t) => t.name));
    const created = [];

    for (let i = 1; i <= count; i++) {
      const tableName = `${prefix}${i}`;
      if (existingNames.has(tableName)) continue;
      const t = await Table.create({
        restaurantId,
        branchId,
        name: tableName,
        seats,
        shape: 'SQUARE',
        x: ((i - 1) % 5) * 18 + 10,
        y: Math.floor((i - 1) / 5) * 22 + 15,
        qrToken: signTableToken(),
        isActive: true,
      });
      created.push(t);
    }

    if (!created.length) {
      return next(new ApiError(400, 'No new tables created (names may already exist).'));
    }

    res.status(201).json({ success: true, data: { createdCount: created.length, tables: created } });
  });
});

export const importOnboardingMenuTemplate = asyncHandler(async (req, res, next) => {
  await ensureStarterTemplatesSeeded();
  const templateKey = String(req.body?.templateKey || 'CAFE').toUpperCase();
  const tpl = await withoutTenantScope(async () => MenuTemplate.findOne({ key: templateKey }).lean());
  if (!tpl) return next(new ApiError(404, 'Menu template not found.'));

  const restaurantId = req.user.restaurantId;
  const branchId = req.user.branchId;

  await runWithTenant(restaurantId, async () => {
    let sort = 1;
    let itemsAdded = 0;
    for (const catBlock of tpl.categories || []) {
      const cat = await Category.create({
        restaurantId,
        branchId,
        name: { en: catBlock.nameEn, hi: catBlock.nameHi || '', gu: catBlock.nameGu || '' },
        station: catBlock.station || 'KITCHEN',
        sortOrder: sort++,
        isActive: true,
      });

      for (const item of catBlock.items || []) {
        await MenuItem.create({
          restaurantId,
          branchId,
          categoryId: cat._id,
          name: { en: item.nameEn, hi: item.nameHi || '', gu: item.nameGu || '' },
          price: item.price,
          isVeg: item.isVeg ?? true,
          isBestseller: Boolean(item.isBestseller),
          isAvailable: true,
        });
        itemsAdded++;
      }
    }

    res.status(201).json({
      success: true,
      data: { message: `Imported ${itemsAdded} items from ${tpl.name} template`, itemsAdded },
    });
  });
});

// SUPERADMIN: Verify Custom Domain CNAME
export const verifyHotelCustomDomain = asyncHandler(async (req, res, next) => {
  const rest = await withoutTenantScope(async () => Restaurant.findById(req.params.id));
  if (!rest) return next(new ApiError(404, 'Restaurant not found.'));
  if (!rest.customDomain) return next(new ApiError(400, 'No custom domain set on this hotel.'));

  try {
    const cnames = await dns.resolveCname(rest.customDomain);
    const expectedTarget = process.env.PLATFORM_CNAME_TARGET || 'cname.heryxstudio.in';
    const matched = cnames.some((c) => c.toLowerCase().includes(expectedTarget.toLowerCase()));
    rest.customDomainVerified = matched;
    await rest.save();
    res.status(200).json({ success: true, data: { verified: matched, cnames } });
  } catch {
    res.status(200).json({
      success: false,
      data: { verified: false, message: 'DNS CNAME record not found yet. Configure CNAME and retry.' },
    });
  }
});

// ANNOUNCEMENTS & MAINTENANCE MODE
export const createAnnouncement = asyncHandler(async (req, res, next) => {
  const { title, message, level = 'INFO', targetAll = true, targetRestaurantIds = [], startsAt, endsAt } = req.body;
  if (!title || !message) return next(new ApiError(400, 'title and message are required.'));

  const ann = await withoutTenantScope(async () =>
    Announcement.create({
      title: String(title).trim(),
      message: String(message).trim(),
      level,
      targetAll: Boolean(targetAll),
      targetRestaurantIds,
      startsAt: startsAt ? new Date(startsAt) : new Date(),
      endsAt: endsAt ? new Date(endsAt) : null,
      createdBy: req.user?.email || 'SUPERADMIN',
    })
  );

  await logSuperAction(req, 'ANNOUNCEMENT_CREATED', null, null, { title: ann.title, level: ann.level }, 'Published announcement');
  res.status(201).json({ success: true, data: { announcement: ann } });
});

export const listActiveAnnouncementsForHotel = asyncHandler(async (req, res) => {
  const restaurantId = req.user?.restaurantId;
  const now = new Date();

  const items = await withoutTenantScope(async () =>
    Announcement.find({
      isActive: true,
      startsAt: { $lte: now },
      $and: [
        { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] },
        {
          $or: [
            { targetAll: true },
            ...(restaurantId ? [{ targetRestaurantIds: restaurantId }] : []),
          ],
        },
      ],
    })
      .sort({ createdAt: -1 })
      .lean()
  );

  res.status(200).json({ success: true, data: { announcements: items } });
});

// SUPPORT TICKETS (works even when hotel is suspended)
export const createSupportTicket = asyncHandler(async (req, res, next) => {
  const { subject, message, priority = 'MEDIUM', screenshotUrl = '' } = req.body;
  const restaurantId = req.user?.restaurantId || req.body?.restaurantId;
  if (!restaurantId || !subject || !message) {
    return next(new ApiError(400, 'subject and message are required.'));
  }

  const ticket = await withoutTenantScope(async () =>
    SupportTicket.create({
      restaurantId,
      createdByUserId: req.user?._id || null,
      createdByEmail: req.user?.email || '',
      subject: String(subject).trim(),
      message: String(message).trim(),
      screenshotUrl: String(screenshotUrl || ''),
      priority,
      status: 'OPEN',
    })
  );

  await sendPlatformEmail({
    to: process.env.SUPPORT_INBOX_EMAIL || 'support@heryxstudio.in',
    subject: `[Ticket #${String(ticket._id).slice(-6)}] ${ticket.subject}`,
    text: ticket.message,
  });

  res.status(201).json({ success: true, data: { ticket } });
});

export const listSuperSupportTickets = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = String(req.query.status).toUpperCase();

  const tickets = await withoutTenantScope(async () =>
    SupportTicket.find(filter)
      .populate('restaurantId', 'name slug status')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
  );

  res.status(200).json({ success: true, data: { tickets } });
});

export const replyOrUpdateSupportTicket = asyncHandler(async (req, res, next) => {
  const { status, message, isInternal = false } = req.body;

  await withoutTenantScope(async () => {
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return next(new ApiError(404, 'Support ticket not found.'));

    if (status && ['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(status)) {
      ticket.status = status;
    }

    if (message && String(message).trim()) {
      ticket.replies.push({
        senderRole: req.user?.role === 'superadmin' ? 'SUPERADMIN' : 'HOTEL_ADMIN',
        senderEmail: req.user?.email || 'system',
        message: String(message).trim(),
        isInternal: Boolean(isInternal),
      });
    }

    await ticket.save();
    await logSuperAction(req, 'SUPPORT_TICKET_UPDATED', ticket.restaurantId, null, { ticketId: ticket._id, status: ticket.status }, 'Updated support ticket');
    res.status(200).json({ success: true, data: { ticket } });
  });
});

// SUPER ADMIN ANNOUNCEMENTS LIST & TOGGLE/DELETE
export const listSuperAnnouncements = asyncHandler(async (_req, res) => {
  const announcements = await withoutTenantScope(async () =>
    Announcement.find().sort({ createdAt: -1 }).limit(50).lean()
  );
  res.status(200).json({ success: true, data: { announcements } });
});

export const toggleOrDeleteAnnouncement = asyncHandler(async (req, res, next) => {
  await withoutTenantScope(async () => {
    const ann = await Announcement.findById(req.params.id);
    if (!ann) return next(new ApiError(404, 'Announcement not found.'));
    if (req.method === 'DELETE') {
      await Announcement.deleteOne({ _id: ann._id });
      await logSuperAction(req, 'ANNOUNCEMENT_DELETED', null, { title: ann.title }, null, 'Deleted announcement');
      return res.status(200).json({ success: true, data: { message: 'Announcement deleted.' } });
    }
    ann.isActive = !ann.isActive;
    await ann.save();
    res.status(200).json({ success: true, data: { announcement: ann } });
  });
});

// MANUAL TRIAL REMINDER TRIGGER FOR ANY HOTEL -> SENDS TO patelherin15@gmail.com & HOTEL OWNER
export const sendManualTrialReminder = asyncHandler(async (req, res, next) => {
  const { getOrCreatePlatformSettings } = await import('../services/billingJob.service.js');
  const { renderBillingReminder } = await import('../templates/billingReminders.js');
  const settings = await getOrCreatePlatformSettings();

  await withoutTenantScope(async () => {
    const rest = await Restaurant.findById(req.params.id).lean();
    if (!rest) return next(new ApiError(404, 'Restaurant not found.'));

    const daysLeft = rest.trialEndsAt
      ? Math.ceil((new Date(rest.trialEndsAt).getTime() - Date.now()) / 86400000)
      : 1;
    const type = daysLeft <= 0 ? 'TRIAL_DAY_14' : 'TRIAL_DAY_13';
    const ownerAlertEmail = settings?.ownerAlertEmail || process.env.OWNER_ALERT_EMAIL || 'patelherin15@gmail.com';
    const tpl = renderBillingReminder(type, {
      hotelName: rest.name,
      dueDate: rest.trialEndsAt,
      planCode: rest.planCode || 'GROWTH',
    });

    await Promise.all([
      sendPlatformEmail({ to: ownerAlertEmail, subject: tpl.subject, text: tpl.text }),
      rest.ownerContact?.email
        ? sendPlatformEmail({ to: rest.ownerContact.email, subject: tpl.subject, text: tpl.text })
        : Promise.resolve(),
    ]);

    await logSuperAction(
      req,
      'MANUAL_TRIAL_REMINDER_SENT',
      rest._id,
      null,
      { to: ownerAlertEmail, hotelEmail: rest.ownerContact?.email },
      `Sent trial reminder for ${rest.name} to ${ownerAlertEmail}`
    );

    res.status(200).json({
      success: true,
      data: {
        message: `Trial reminder sent to ${ownerAlertEmail}${rest.ownerContact?.email ? ` & ${rest.ownerContact.email}` : ''}`,
      },
    });
  });
});

// SUPER ADMIN OVERVIEW DASHBOARD METRICS (Auto-evaluates Day 13 / Day 14 Trial Reminders on Owner Dashboard load)
export const getSuperOverviewMetrics = asyncHandler(async (req, res) => {
  const { getOrCreatePlatformSettings, evaluateTrialRemindersForRestaurant } = await import(
    '../services/billingJob.service.js'
  );
  const settings = await getOrCreatePlatformSettings();

  await withoutTenantScope(async () => {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000);
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 86400000);
    const in7Days = new Date(now.getTime() + 7 * 86400000);

    const [hotels, recentOrders, openTickets, overdueInvoices] = await Promise.all([
      Restaurant.find({ isDeleted: { $ne: true } }).lean(),
      Order.find({ createdAt: { $gte: fourteenDaysAgo } }).select('restaurantId createdAt').lean(),
      SupportTicket.countDocuments({ status: { $in: ['OPEN', 'IN_PROGRESS'] } }),
      PlatformInvoice.find({ status: 'OVERDUE' }).lean(),
    ]);

    const statusCounts = { TRIAL: 0, ACTIVE: 0, PAST_DUE: 0, SUSPENDED: 0, CANCELLED: 0 };
    let trialsEndingThisWeek = 0;
    let newSignups7d = 0;
    const trialAlerts = [];

    for (const h of hotels) {
      if (statusCounts[h.status] !== undefined) statusCounts[h.status]++;
      if (h.status === 'TRIAL' && h.trialEndsAt) {
        const msLeft = new Date(h.trialEndsAt).getTime() - now.getTime();
        const daysLeft = Math.ceil(msLeft / 86400000);
        const dayNumber = Math.min(14, Math.max(1, 14 - daysLeft));

        if (new Date(h.trialEndsAt) <= in7Days) {
          trialsEndingThisWeek++;
        }

        // Trigger Day 13 / Day 14 email reminder automatically when Owner opens dashboard
        if (daysLeft <= 1) {
          await evaluateTrialRemindersForRestaurant(h, settings, req);
          trialAlerts.push({
            id: h._id,
            name: h.name,
            slug: h.slug,
            planCode: h.planCode || 'GROWTH',
            ownerEmail: h.ownerContact?.email || '',
            trialEndsAt: h.trialEndsAt,
            daysLeft,
            dayNumber: daysLeft <= 0 ? 14 : 13,
            alertEmail: settings?.ownerAlertEmail || 'patelherin15@gmail.com',
          });
        }
      }
      if (h.createdAt && new Date(h.createdAt) >= sevenDaysAgo) {
        newSignups7d++;
      }
    }

    const activeRestaurantIds = new Set(recentOrders.map((o) => String(o.restaurantId)));
    const churnRiskHotels = hotels.filter((h) => !activeRestaurantIds.has(String(h._id))).length;
    const overdueAmount = overdueInvoices.reduce((s, i) => s + Number(i.total || 0), 0);

    const io = getIO();
    const activeSockets = io ? (await io.fetchSockets()).length : 0;

    res.status(200).json({
      success: true,
      data: {
        totalHotels: hotels.length,
        statusCounts,
        trialsEndingThisWeek,
        trialAlerts,
        ownerAlertEmail: settings?.ownerAlertEmail || 'patelherin15@gmail.com',
        newSignups7d,
        churnRiskHotels,
        openTickets,
        overdueAmount,
        systemHealth: {
          activeSockets,
          uptimeSec: Math.floor(process.uptime()),
        },
      },
    });
  });
});
