import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.plugin.js';

const ref = (name) => ({ type: mongoose.Schema.Types.ObjectId, ref: name, required: true });
const bookingSchema = new mongoose.Schema(
  {
    restaurantId: ref('Restaurant'),
    branchId: ref('Branch'),
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    people: { type: Number, required: true, min: 1 },
    at: { type: Date, required: true },
    status: { type: String, enum: ['WAITING', 'SEATED', 'CANCELLED'], default: 'WAITING' },
  },
  { timestamps: true }
);
bookingSchema.plugin(tenantScopePlugin);
export const Booking = mongoose.model('Booking', bookingSchema);
