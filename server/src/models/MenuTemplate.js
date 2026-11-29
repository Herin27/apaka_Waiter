import mongoose from 'mongoose';

const templateItemSchema = new mongoose.Schema(
  {
    nameEn: { type: String, required: true },
    nameHi: { type: String, default: '' },
    nameGu: { type: String, default: '' },
    price: { type: Number, required: true, min: 0 },
    isVeg: { type: Boolean, default: true },
    isBestseller: { type: Boolean, default: false },
  },
  { _id: false }
);

const templateCategorySchema = new mongoose.Schema(
  {
    nameEn: { type: String, required: true },
    nameHi: { type: String, default: '' },
    nameGu: { type: String, default: '' },
    station: { type: String, enum: ['KITCHEN', 'BAR', 'PASTRY'], default: 'KITCHEN' },
    items: { type: [templateItemSchema], default: [] },
  },
  { _id: false }
);

const menuTemplateSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    categories: { type: [templateCategorySchema], default: [] },
  },
  { timestamps: true }
);

export const MenuTemplate = mongoose.model('MenuTemplate', menuTemplateSchema);
