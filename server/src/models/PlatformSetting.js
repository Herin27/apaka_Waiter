import mongoose from 'mongoose';

const platformSettingSchema = new mongoose.Schema(
  {
    singletonKey: { type: String, default: 'HERYXSTUDIO_PLATFORM', unique: true },
    companyName: { type: String, default: 'HeryxStudio' },
    gstin: { type: String, default: '' },
    address: { type: String, default: 'Gujarat, India' },
    bankDetails: { type: String, default: 'HDFC Bank • A/C: 50200000000000 • IFSC: HDFC0000001' },
    upiId: { type: String, default: 'heryxstudio@okaxis' },
    supportPhone: { type: String, default: '+91-98250-00000' },
    supportEmail: { type: String, default: 'support@heryxstudio.in' },
    ownerAlertEmail: { type: String, default: 'patelherin15@gmail.com' },
    defaultSetupFee: { type: Number, default: 12000, min: 0 },
    supportWhatsapp: { type: String, default: 'https://wa.me/919825000000' },
    defaultGraceDays: { type: Number, default: 5, min: 0 },
    invoiceLeadDays: { type: Number, default: 7, min: 1 },
    invoicePrefix: { type: String, default: 'HS-2026' },
    autoSuspendEnabled: { type: Boolean, default: true },
    lastBillingJobAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const PlatformSetting = mongoose.model('PlatformSetting', platformSettingSchema);
