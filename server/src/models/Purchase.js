import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.plugin.js';

const ref = (name) => ({ type: mongoose.Schema.Types.ObjectId, ref: name, required: true });

const supplierSchema = new mongoose.Schema(
  { restaurantId: ref('Restaurant'), branchId: ref('Branch'), name: { type: String, required: true, trim: true }, phone: String, gstin: String },
  { timestamps: true }
);
const purchaseSchema = new mongoose.Schema(
  {
    restaurantId: ref('Restaurant'),
    branchId: ref('Branch'),
    supplierId: ref('Supplier'),
    billNo: String,
    lines: [{ ingredientId: ref('Ingredient'), name: String, qty: Number, unit: String, amount: Number }],
    total: Number,
    paid: { type: Number, default: 0 },
    by: String,
  },
  { timestamps: true }
);
supplierSchema.plugin(tenantScopePlugin);
purchaseSchema.plugin(tenantScopePlugin);
export const Supplier = mongoose.model('Supplier', supplierSchema);
export const Purchase = mongoose.model('Purchase', purchaseSchema);
