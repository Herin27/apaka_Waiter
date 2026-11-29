import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.plugin.js';

const localizedTextSchema = new mongoose.Schema(
  {
    en: { type: String, required: true, trim: true },
    hi: { type: String, trim: true, default: '' },
    gu: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const localizedOptionalTextSchema = new mongoose.Schema(
  {
    en: { type: String, trim: true, default: '' },
    hi: { type: String, trim: true, default: '' },
    gu: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const variantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const addonSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const recipeItemSchema = new mongoose.Schema(
  {
    ingredientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient', required: true },
    qtyPerServing: { type: Number, required: true, min: 0.001 },
  },
  { _id: false }
);

const menuItemSchema = new mongoose.Schema(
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
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
      index: true,
    },
    slug: { type: String, trim: true, lowercase: true },
    name: { type: localizedTextSchema, required: true },
    description: { type: localizedOptionalTextSchema, default: () => ({}) },
    price: { type: Number, required: true, min: 0 },
    image: { type: String, default: '' },
    isVeg: { type: Boolean, default: true },
    isVegan: { type: Boolean, default: false },
    isJain: { type: Boolean, default: false },
    spiceLevel: { type: Number, min: 0, max: 3, default: 0 },
    sweetLevel: { type: Number, min: 0, max: 3, default: 0 },
    calories: { type: Number, min: 0, default: 0 },
    servingSize: { type: String, trim: true, default: '' },
    chefNote: { type: String, trim: true, default: '' },
    ingredientsList: { type: [String], default: [] },
    allergens: { type: [String], default: [] },
    prepTimeMin: { type: Number, default: 12, min: 1 },
    variants: { type: [variantSchema], default: [] },
    addons: { type: [addonSchema], default: [] },
    recipe: { type: [recipeItemSchema], default: [] },
    isAvailable: { type: Boolean, default: true },
    isBestseller: { type: Boolean, default: false },
    tags: { type: [String], default: [] },
  },
  { timestamps: true }
);

menuItemSchema.pre('validate', function (next) {
  if (!this.slug && this.name?.en) {
    this.slug = `${this.name.en
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${String(this._id).slice(-5)}`;
  }
  next();
});

menuItemSchema.index({ restaurantId: 1, slug: 1 }, { unique: true, sparse: true });
menuItemSchema.index({ restaurantId: 1, branchId: 1, categoryId: 1, isAvailable: 1 });
menuItemSchema.plugin(tenantScopePlugin);

export const MenuItem = mongoose.model('MenuItem', menuItemSchema);
