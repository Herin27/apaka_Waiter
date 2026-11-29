import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.plugin.js';

const tableSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    seats: { type: Number, default: 4, min: 1 },
    shape: { type: String, enum: ['SQUARE', 'ROUND', 'RECTANGLE'], default: 'SQUARE' },
    x: { type: Number, default: 0 },
    y: { type: Number, default: 0 },
    section: { type: String, default: 'Main Hall' },
    qrToken: { type: String, required: true, unique: true },
    isActive: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['EMPTY', 'SEATED', 'ORDERING', 'WAITING', 'PREPARING', 'READY', 'NEEDS_BILL', 'NEEDS_HELP'],
      default: 'EMPTY',
    },
  },
  { timestamps: true }
);

tableSchema.index({ restaurantId: 1, branchId: 1, name: 1 }, { unique: true });
tableSchema.plugin(tenantScopePlugin);

export const Table = mongoose.model('Table', tableSchema);
