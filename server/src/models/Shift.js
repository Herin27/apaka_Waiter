import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.plugin.js';

const ref = (name) => ({ type: mongoose.Schema.Types.ObjectId, ref: name, required: true, index: true });
const shiftSchema = new mongoose.Schema(
  {
    restaurantId: ref('Restaurant'),
    branchId: ref('Branch'),
    openedBy: String,
    openingCash: { type: Number, required: true, min: 0 },
    movements: [{ type: { type: String, enum: ['IN', 'OUT'] }, amount: { type: Number, min: 0 }, reason: String, by: String, at: { type: Date, default: Date.now } }],
    closedAt: { type: Date, default: null },
    closedBy: String,
    countedCash: Number,
    expectedCash: Number,
  },
  { timestamps: true }
);
// Only one open drawer per branch
shiftSchema.index({ branchId: 1 }, { unique: true, partialFilterExpression: { closedAt: null } });
shiftSchema.plugin(tenantScopePlugin);
export const Shift = mongoose.model('Shift', shiftSchema);
