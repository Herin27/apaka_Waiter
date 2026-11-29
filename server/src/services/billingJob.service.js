import { nanoid } from 'nanoid';
import {
  BillingReminderLog,
  Plan,
  PlatformInvoice,
  PlatformSetting,
  Restaurant,
  Subscription,
} from '../models/index.js';
import { env } from '../config/env.js';
import { withoutTenantScope } from '../context/tenantContext.js';
import { logSuperAction } from './superAudit.service.js';
import { sendPlatformEmail } from './mail.service.js';
import { renderBillingReminder } from '../templates/billingReminders.js';
import { invalidateRestaurantStatusCache } from './tenantStatusCache.service.js';
import { emitToRestaurant, emitToSuper, disconnectRestaurantSockets } from '../sockets/index.js';

export const getOrCreatePlatformSettings = async () => {
  return withoutTenantScope(async () => {
    let doc = await PlatformSetting.findOne({ singletonKey: 'HERYXSTUDIO_PLATFORM' });
    if (!doc) {
      doc = await PlatformSetting.create({
        singletonKey: 'HERYXSTUDIO_PLATFORM',
        ownerAlertEmail: env.OWNER_ALERT_EMAIL || 'patelherin15@gmail.com',
        defaultSetupFee: 12000,
      });
    }
    return doc;
  });
};

const sendIdempotentReminder = async (invoice, restaurant, reminderType, graceDays) => {
  const exists = await withoutTenantScope(async () =>
    BillingReminderLog.findOne({ invoiceId: invoice._id, reminderType }).lean()
  );
  if (exists) return false;

  const tpl = renderBillingReminder(reminderType, {
    hotelName: restaurant.name,
    invoiceNo: invoice.invoiceNo,
    amount: invoice.total,
    dueDate: invoice.dueDate,
    graceDays,
  });

  await sendPlatformEmail({
    to: restaurant.ownerContact?.email,
    subject: tpl.subject,
    text: tpl.text,
  });

  await withoutTenantScope(async () =>
    BillingReminderLog.create({
      invoiceId: invoice._id,
      restaurantId: restaurant._id,
      reminderType,
    })
  );
  return true;
};

export const evaluateTrialRemindersForRestaurant = async (rest, settings, req = null) => {
  if (!rest || rest.status !== 'TRIAL' || !rest.trialEndsAt) return [];

  const now = new Date();
  const trialEndMs = new Date(rest.trialEndsAt).getTime();
  const msRemaining = trialEndMs - now.getTime();
  const daysRemaining = Math.ceil(msRemaining / 86400000);
  const ownerAlertEmail =
    settings?.ownerAlertEmail || env.OWNER_ALERT_EMAIL || 'patelherin15@gmail.com';

  const planDoc = rest.planCode
    ? await withoutTenantScope(() => Plan.findOne({ code: rest.planCode }).lean())
    : null;
  const monthlyPrice = planDoc?.priceMonthly ?? 999;

  const triggered = [];

  // Day 13 of 14-day trial => 1 day remaining (0 < daysRemaining <= 1)
  if (daysRemaining === 1) {
    const reminderKey = `TRIAL_DAY_13_${new Date(rest.trialEndsAt).toISOString().slice(0, 10)}`;
    const already = await withoutTenantScope(() =>
      BillingReminderLog.findOne({ restaurantId: rest._id, reminderType: reminderKey }).lean()
    );
    if (!already) {
      const tpl = renderBillingReminder('TRIAL_DAY_13', {
        hotelName: rest.name,
        dueDate: rest.trialEndsAt,
        planCode: rest.planCode || 'GROWTH',
        monthlyPrice,
      });
      await Promise.all([
        sendPlatformEmail({ to: ownerAlertEmail, subject: tpl.subject, text: tpl.text }),
        rest.ownerContact?.email
          ? sendPlatformEmail({ to: rest.ownerContact.email, subject: tpl.subject, text: tpl.text })
          : Promise.resolve(),
      ]);
      await withoutTenantScope(() =>
        BillingReminderLog.create({
          restaurantId: rest._id,
          reminderType: reminderKey,
        })
      );
      await logSuperAction(
        req,
        'TRIAL_DAY_13_REMINDER_SENT',
        rest._id,
        null,
        { to: ownerAlertEmail, hotelEmail: rest.ownerContact?.email, trialEndsAt: rest.trialEndsAt },
        `Sent Day 13 trial reminder to ${ownerAlertEmail}`
      );
      triggered.push('TRIAL_DAY_13');
    }
  }

  // Day 14 (final day) or expired today => daysRemaining <= 0
  if (daysRemaining <= 0) {
    const reminderKey = `TRIAL_DAY_14_${new Date(rest.trialEndsAt).toISOString().slice(0, 10)}`;
    const already = await withoutTenantScope(() =>
      BillingReminderLog.findOne({ restaurantId: rest._id, reminderType: reminderKey }).lean()
    );
    if (!already) {
      const tpl = renderBillingReminder('TRIAL_DAY_14', {
        hotelName: rest.name,
        dueDate: rest.trialEndsAt,
        planCode: rest.planCode || 'GROWTH',
        monthlyPrice,
      });
      await Promise.all([
        sendPlatformEmail({ to: ownerAlertEmail, subject: tpl.subject, text: tpl.text }),
        rest.ownerContact?.email
          ? sendPlatformEmail({ to: rest.ownerContact.email, subject: tpl.subject, text: tpl.text })
          : Promise.resolve(),
      ]);
      await withoutTenantScope(() =>
        BillingReminderLog.create({
          restaurantId: rest._id,
          reminderType: reminderKey,
        })
      );
      await logSuperAction(
        req,
        'TRIAL_DAY_14_REMINDER_SENT',
        rest._id,
        null,
        { to: ownerAlertEmail, hotelEmail: rest.ownerContact?.email, trialEndsAt: rest.trialEndsAt },
        `Sent Day 14 trial reminder to ${ownerAlertEmail}`
      );
      triggered.push('TRIAL_DAY_14');
    }
  }

  return triggered;
};

export const runBillingLifecycleJob = async (req = null) => {
  const settings = await getOrCreatePlatformSettings();
  const now = new Date();
  const leadMs = Number(settings.invoiceLeadDays ?? 7) * 86400000;
  const defaultGraceDays = Number(settings.defaultGraceDays ?? 5);

  let invoicesCreated = 0;
  let markedOverdue = 0;
  let autoSuspended = 0;
  let remindersSent = 0;

  await withoutTenantScope(async () => {
    const restaurants = await Restaurant.find({ isDeleted: { $ne: true } });

    for (const rest of restaurants) {
      const graceDays = Number(rest.graceDays ?? defaultGraceDays);

      // 1. Check Day 13 & Day 14 reminders for 14-day trials, and transition expired trials
      if (rest.status === 'TRIAL' && rest.trialEndsAt) {
        const sentTrialNotices = await evaluateTrialRemindersForRestaurant(rest, settings, req);
        remindersSent += sentTrialNotices.length;

        const trialEndMs = new Date(rest.trialEndsAt).getTime();
        if (now.getTime() > trialEndMs) {
          const graceDeadline = trialEndMs + graceDays * 86400000;
          if (settings.autoSuspendEnabled && now.getTime() > graceDeadline) {
            rest.status = 'SUSPENDED';
            rest.suspendedAt = now;
            rest.suspendedReason = 'Trial expired & monthly package not activated';
            rest.suspendedBy = 'system';
            await rest.save();
            invalidateRestaurantStatusCache(rest._id);
            emitToRestaurant(rest._id, 'restaurant:status', { restaurantId: String(rest._id), status: 'SUSPENDED' });
            emitToSuper('restaurant:status', { restaurantId: String(rest._id), status: 'SUSPENDED' });
            await disconnectRestaurantSockets(rest._id, { status: 'SUSPENDED' });
            await logSuperAction(req, 'AUTO_SUSPEND_TRIAL_EXPIRED', rest._id, { status: 'TRIAL' }, { status: 'SUSPENDED' }, 'Trial expired past grace window');
            autoSuspended++;
            continue;
          } else {
            rest.status = 'PAST_DUE';
            await rest.save();
            invalidateRestaurantStatusCache(rest._id);
            markedOverdue++;
          }
        }
      }

      // 2. Generate upcoming monthly invoice X days before currentPeriodEnd
      if (rest.currentPeriodEnd) {
        const periodEnd = new Date(rest.currentPeriodEnd);
        if (periodEnd.getTime() - now.getTime() <= leadMs) {
          const existingInv = await PlatformInvoice.findOne({
            restaurantId: rest._id,
            status: { $in: ['DRAFT', 'SENT', 'OVERDUE'] },
          });

          if (!existingInv) {
            const sub = await Subscription.findOne({ restaurantId: rest._id }).populate('planId');
            const planDoc = sub?.planId || (await Plan.findOne({ code: rest.planCode || 'GROWTH' }).lean());
            const basePrice =
              sub?.billingCycle === 'YEARLY'
                ? planDoc?.priceYearly || 9990
                : planDoc?.priceMonthly || 999;

            const discountPct = Number(sub?.discountPercent || 0);
            const discountAmt = Math.round((basePrice * discountPct) / 100);
            const taxable = Math.max(0, basePrice - discountAmt);
            const gstPct = Number(sub?.gstPercent ?? 18);
            const gstAmt = Math.round((taxable * gstPct) / 100);
            const totalAmt = taxable + gstAmt;

            const invoiceNo = `${settings.invoicePrefix || 'HS-2026'}-${nanoid(6).toUpperCase()}`;
            const createdInv = await PlatformInvoice.create({
              invoiceNo,
              restaurantId: rest._id,
              subscriptionId: sub?._id || null,
              period: {
                from: rest.currentPeriodStart || now,
                to: periodEnd,
              },
              lineItems: [
                {
                  description: `Aapka Waiter ${rest.planCode || 'GROWTH'} Monthly Subscription`,
                  qty: 1,
                  unitPrice: basePrice,
                  amount: basePrice,
                },
              ],
              subtotal: basePrice,
              discount: discountAmt,
              gst: gstAmt,
              total: totalAmt,
              status: 'SENT',
              dueDate: periodEnd,
            });

            invoicesCreated++;
            const sent = await sendIdempotentReminder(createdInv, rest, 'DUE_IN_7D', graceDays);
            if (sent) remindersSent++;
          }
        }
      }

      // 3. Evaluate open/sent/overdue invoices
      const openInvoices = await PlatformInvoice.find({
        restaurantId: rest._id,
        status: { $in: ['SENT', 'OVERDUE'] },
      });

      for (const inv of openInvoices) {
        const dueMs = new Date(inv.dueDate).getTime();
        const graceDeadlineMs = dueMs + graceDays * 86400000;

        if (now.getTime() >= dueMs && now.getTime() <= graceDeadlineMs) {
          if (inv.status !== 'OVERDUE') {
            inv.status = 'OVERDUE';
            await inv.save();
            markedOverdue++;
          }
          if (rest.status === 'ACTIVE' || rest.status === 'TRIAL') {
            rest.status = 'PAST_DUE';
            await rest.save();
            invalidateRestaurantStatusCache(rest._id);
          }

          const diffDays = Math.floor((now.getTime() - dueMs) / 86400000);
          if (diffDays === 0) {
            if (await sendIdempotentReminder(inv, rest, 'DUE_TODAY', graceDays)) remindersSent++;
          } else if (diffDays >= 1) {
            if (await sendIdempotentReminder(inv, rest, 'OVERDUE_1D', graceDays)) remindersSent++;
          }
        } else if (now.getTime() > graceDeadlineMs) {
          if (inv.status !== 'OVERDUE') {
            inv.status = 'OVERDUE';
            await inv.save();
          }

          if (settings.autoSuspendEnabled && rest.status !== 'SUSPENDED') {
            const before = { status: rest.status };
            rest.status = 'SUSPENDED';
            rest.suspendedAt = now;
            rest.suspendedReason = 'Payment overdue';
            rest.suspendedBy = 'system';
            await rest.save();

            invalidateRestaurantStatusCache(rest._id);
            emitToRestaurant(rest._id, 'restaurant:status', {
              restaurantId: String(rest._id),
              status: 'SUSPENDED',
              suspendedReason: 'Payment overdue',
            });
            emitToSuper('restaurant:status', {
              restaurantId: String(rest._id),
              status: 'SUSPENDED',
            });
            await disconnectRestaurantSockets(rest._id, {
              status: 'SUSPENDED',
              suspendedReason: 'Payment overdue',
            });

            await logSuperAction(
              req,
              'AUTO_SUSPEND_PAYMENT_OVERDUE',
              rest._id,
              before,
              { status: 'SUSPENDED', invoiceNo: inv.invoiceNo },
              `Auto-suspended after ${graceDays} grace days for invoice ${inv.invoiceNo}`
            );

            if (await sendIdempotentReminder(inv, rest, 'SUSPENDED_NOTICE', graceDays)) {
              remindersSent++;
            }
            autoSuspended++;
          }
        }
      }
    }

    settings.lastBillingJobAt = now;
    await settings.save();
  });

  return {
    invoicesCreated,
    markedOverdue,
    autoSuspended,
    remindersSent,
    ranAt: now,
  };
};
