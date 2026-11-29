import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    level: {
      type: String,
      enum: ['INFO', 'WARNING', 'CRITICAL'],
      default: 'INFO',
    },
    targetAll: { type: Boolean, default: true },
    targetRestaurantIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant' }],
    startsAt: { type: Date, default: Date.now },
    endsAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: String, default: 'SUPERADMIN' },
  },
  { timestamps: true }
);

export const Announcement = mongoose.model('Announcement', announcementSchema);
