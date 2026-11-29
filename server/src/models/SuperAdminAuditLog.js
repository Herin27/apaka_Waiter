import mongoose from 'mongoose';

const superAdminAuditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    actorEmail: { type: String, default: '' },
    superRole: {
      type: String,
      enum: ['OWNER', 'FINANCE', 'SUPPORT', 'SYSTEM', 'UNKNOWN'],
      default: 'OWNER',
    },
    action: { type: String, required: true, index: true },
    targetRestaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      default: null,
      index: true,
    },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    note: { type: String, default: '' },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

// Enforce append-only semantics on SuperAdminAuditLog
const blockMutation = function (next) {
  next(new Error('[AuditLogImmutableError] SuperAdminAuditLog is append-only and cannot be modified or deleted.'));
};

superAdminAuditLogSchema.pre('updateOne', blockMutation);
superAdminAuditLogSchema.pre('updateMany', blockMutation);
superAdminAuditLogSchema.pre('findOneAndUpdate', blockMutation);
superAdminAuditLogSchema.pre('findOneAndDelete', blockMutation);
superAdminAuditLogSchema.pre('deleteOne', blockMutation);
superAdminAuditLogSchema.pre('deleteMany', blockMutation);

export const SuperAdminAuditLog = mongoose.model('SuperAdminAuditLog', superAdminAuditLogSchema);
