import mongoose from 'mongoose';

const errorLogSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      default: null,
      index: true,
    },
    source: {
      type: String,
      enum: ['API', 'PAYMENT', 'SOCKET', 'CRON'],
      default: 'API',
    },
    method: { type: String, default: '' },
    path: { type: String, default: '' },
    statusCode: { type: Number, default: 500 },
    message: { type: String, required: true },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: 14 * 24 * 60 * 60, // Auto-delete after 14 days
    },
  },
  { timestamps: false }
);

export const ErrorLog = mongoose.model('ErrorLog', errorLogSchema);
