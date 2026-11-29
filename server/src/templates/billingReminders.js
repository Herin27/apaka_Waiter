export const renderBillingReminder = (type, ctx = {}) => {
  const hotelName = ctx.hotelName || 'Partner Hotel';
  const invoiceNo = ctx.invoiceNo || 'HS-2026-0001';
  const amount = ctx.amount ?? 0;
  const dueDateStr = ctx.dueDate ? new Date(ctx.dueDate).toLocaleDateString('en-IN') : 'soon';
  const graceDays = ctx.graceDays ?? 5;
  const planCode = ctx.planCode || 'GROWTH';
  const monthlyPrice = ctx.monthlyPrice ?? 999;

  switch (type) {
    case 'TRIAL_DAY_13':
      return {
        subject: `⏳ Day 13 Trial Reminder: ${hotelName} — 1 Day Left in 14-Day Trial`,
        text: `Hello! ${hotelName} is on Day 13 of its 14-day free trial (ends ${dueDateStr}). Please confirm their ${planCode} monthly package (₹${monthlyPrice}/month) to continue uninterrupted service.`,
      };
    case 'TRIAL_DAY_14':
      return {
        subject: `🚨 Day 14 Trial Ending Today: ${hotelName} — Activate Monthly Package`,
        text: `Hello! Today is Day 14 (final day) of the free trial for ${hotelName} (ends ${dueDateStr}). Activate their ${planCode} monthly subscription (₹${monthlyPrice}/month) now.`,
      };
    case 'DUE_IN_7D':
      return {
        subject: `Upcoming Invoice ${invoiceNo} for ${hotelName} (Due ${dueDateStr})`,
        text: `Hello ${hotelName}, invoice ${invoiceNo} for ₹${amount} is due on ${dueDateStr}. Please pay before the due date to avoid service interruption.`,
      };
    case 'DUE_TODAY':
      return {
        subject: `Invoice ${invoiceNo} Due Today — ${hotelName}`,
        text: `Hello ${hotelName}, your subscription invoice ${invoiceNo} for ₹${amount} is due today (${dueDateStr}). A ${graceDays}-day grace window applies.`,
      };
    case 'OVERDUE_1D':
      return {
        subject: `Overdue Notice: Invoice ${invoiceNo} for ${hotelName}`,
        text: `Hello ${hotelName}, invoice ${invoiceNo} (₹${amount}) is now overdue. Please complete payment within the ${graceDays}-day grace period before automatic suspension.`,
      };
    case 'SUSPENDED_NOTICE':
      return {
        subject: `Subscription Paused — ${hotelName}`,
        text: `Hello ${hotelName}, your Aapka Waiter subscription has been paused due to overdue payment on invoice ${invoiceNo}. Settle online to restore service immediately.`,
      };
    default:
      return {
        subject: `Billing Update — ${hotelName}`,
        text: `Billing notice for ${hotelName} regarding invoice ${invoiceNo} (₹${amount}).`,
      };
  }
};
