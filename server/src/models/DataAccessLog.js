import mongoose from 'mongoose';

const dataAccessLogSchema = new mongoose.Schema(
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
      enum: ['OWNER', 'FINANCE', 'SUPPORT', 'SYSTEM'],
      default: 'SUPPORT',
    },
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    section: { type: String, required: true, index: true },
    mode: {
      type: String,
      enum: ['INSPECT', 'REVEAL_PII', 'IMPERSONATE', 'EXPORT'],
      default: 'INSPECT',
    },
    reason: { type: String, default: '' },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    accessedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export const DataAccessLog = mongoose.model('DataAccessLog', dataAccessLogSchema);
