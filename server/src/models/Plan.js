import mongoose from 'mongoose';

const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    setupFee: { type: Number, default: 12000, min: 0 },
    priceMonthly: { type: Number, required: true, min: 0 },
    priceYearly: { type: Number, required: true, min: 0 },
    description: { type: String, default: '' },
    currency: { type: String, default: 'INR' },
    trialDays: { type: Number, default: 14, min: 0 },
    allowedScreens: {
      type: [String],
      default: () => [
        'admin',
        'waiter',
        'kitchen',
        'cashier',
        'analytics',
        'floor',
        'menu',
        'inventory',
        'tables',
        'staff',
        'coupons',
        'customers',
        'feedback',
        'settings',
        'logs',
        'billing',
      ],
    },
    limits: {
      maxBranches: { type: Number, default: 1 },
      maxTables: { type: Number, default: 10 },
      maxStaff: { type: Number, default: 10 },
      maxMenuItems: { type: Number, default: 100 },
    },
    featureFlags: {
      ai: { type: Boolean, default: false },
      loyalty: { type: Boolean, default: false },
      inventory: { type: Boolean, default: false },
      whatsapp: { type: Boolean, default: false },
      analyticsPro: { type: Boolean, default: false },
      customDomain: { type: Boolean, default: false },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Plan = mongoose.model('Plan', planSchema);
