import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.plugin.js';

const userSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      default: null,
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      default: null,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['superadmin', 'admin', 'waiter', 'kitchen', 'cashier'],
      required: true,
    },
    allowedScreens: {
      type: [String],
      default: null, // null means inherit role/plan defaults; array explicitly restricts allowed screen keys
    },
    superRole: {
      type: String,
      enum: ['OWNER', 'FINANCE', 'SUPPORT', null],
      default: null,
    },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, default: '', select: false },
    twoFactorTempSecret: { type: String, default: '', select: false },
    twoFactorBackupCodes: { type: [String], default: [], select: false },
    isActive: { type: Boolean, default: true },
    passwordChangedAt: { type: Date },
    passwordSetupHash: { type: String, select: false },
    passwordSetupExpires: { type: Date, select: false },
    assignedTables: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Table' }],
  },
  { timestamps: true }
);

userSchema.plugin(tenantScopePlugin);

userSchema.pre('save', function (next) {
  if (!this.isNew && this.isModified('passwordHash')) this.passwordChangedAt = new Date();
  next();
});

export const User = mongoose.model('User', userSchema);
