import mongoose from 'mongoose';

const billingReminderLogSchema = new mongoose.Schema(
  {
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PlatformInvoice',
      required: true,
      index: true,
    },
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    reminderType: {
      type: String,
      enum: ['DUE_IN_7D', 'DUE_TODAY', 'OVERDUE_1D', 'SUSPENDED_NOTICE'],
      required: true,
    },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

billingReminderLogSchema.index({ invoiceId: 1, reminderType: 1 }, { unique: true });

export const BillingReminderLog = mongoose.model('BillingReminderLog', billingReminderLogSchema);
