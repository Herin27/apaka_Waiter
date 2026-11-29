import { Category, MenuItem } from '../models/index.js';
import { runWithTenant } from '../context/tenantContext.js';

const STARTER_TEMPLATES = {
  CAFE: [
    {
      category: { en: 'Specialty Coffee', hi: 'स्पेशल कॉफ़ी', gu: 'સ્પેશિયલ કોફી' },
      station: 'BAR',
      items: [
        { name: { en: 'Cold Brew', hi: 'कोल्ड ब्रू', gu: 'કોલ્ડ બ્રૂ' }, price: 180, isVeg: true, isBestseller: true },
        { name: { en: 'Hazelnut Cappuccino', hi: 'हेज़लनट कैपुचीनो', gu: 'હેઝલનટ કેપુચીનો' }, price: 210, isVeg: true },
      ],
    },
    {
      category: { en: 'Bistro Bites', hi: 'बिस्ट्रो बाइट्स', gu: 'બિસ્ટ્રો બાઈટ્સ' },
      station: 'KITCHEN',
      items: [
        { name: { en: 'Peri Peri Fries', hi: 'पेरी पेरी फ्राइज़', gu: 'પેરી પેરી ફ્રાઈઝ' }, price: 150, isVeg: true, isBestseller: true },
        { name: { en: 'Grilled Veg Sandwich', hi: 'ग्रिल्ड वेज सैंडविच', gu: 'ગ્રીલ્ડ વેજ સેન્ડવીચ' }, price: 190, isVeg: true },
      ],
    },
  ],
  INDIAN: [
    {
      category: { en: 'Starters & Tandoor', hi: 'स्टार्टर्स और तंदूर', gu: 'સ્ટાર્ટર્સ અને તંદૂર' },
      station: 'KITCHEN',
      items: [
        { name: { en: 'Paneer Tikka', hi: 'पनीर टिक्का', gu: 'પનીર ટિક્કા' }, price: 280, isVeg: true, isBestseller: true },
      ],
    },
    {
      category: { en: 'Main Course & Breads', hi: 'मेन कोर्स और ब्रेड्स', gu: 'મેઈન કોર્સ અને બ્રેડ્સ' },
      station: 'KITCHEN',
      items: [
        { name: { en: 'Butter Paneer Masala', hi: 'बटर पनीर मसाला', gu: 'બટર પનીર મસાલા' }, price: 320, isVeg: true, isBestseller: true },
        { name: { en: 'Garlic Naan', hi: 'गार्लिक नान', gu: 'ગાર્લિક નાન' }, price: 65, isVeg: true },
      ],
    },
  ],
  FAST_FOOD: [
    {
      category: { en: 'Burgers & Wraps', hi: 'बर्गर्स और रैप्स', gu: 'બર્ગર્સ અને રેપ્સ' },
      station: 'KITCHEN',
      items: [
        { name: { en: 'Crispy Veg Burger', hi: 'क्रिस्पी वेज बर्गर', gu: 'ક્રિસ્પી વેજ બર્ગર' }, price: 149, isVeg: true, isBestseller: true },
        { name: { en: 'Paneer Wrap', hi: 'पनीर रैप', gu: 'પનીર રેપ' }, price: 169, isVeg: true },
      ],
    },
    {
      category: { en: 'Coolers', hi: 'कूलर्स', gu: 'કૂલર્સ' },
      station: 'BAR',
      items: [
        { name: { en: 'Lemon Mint Cooler', hi: 'लेमन मिंट कूलर', gu: 'લેમન મિન્ટ કૂલર' }, price: 110, isVeg: true },
      ],
    },
  ],
};

export const seedStarterMenuForBranch = async ({ restaurantId, branchId, templateKey = 'CAFE' }) => {
  const key = String(templateKey || 'CAFE').toUpperCase();
  const blocks = STARTER_TEMPLATES[key] || STARTER_TEMPLATES.CAFE;

  return runWithTenant(restaurantId, async () => {
    let sortOrder = 1;
    let createdItems = 0;

    for (const block of blocks) {
      const cat = await Category.create({
        restaurantId,
        branchId,
        name: block.category,
        station: block.station,
        sortOrder: sortOrder++,
        isActive: true,
      });

      for (const item of block.items) {
        await MenuItem.create({
          restaurantId,
          branchId,
          categoryId: cat._id,
          name: item.name,
          price: item.price,
          isVeg: item.isVeg ?? true,
          isBestseller: Boolean(item.isBestseller),
          isAvailable: true,
        });
        createdItems++;
      }
    }

    return { categoriesCreated: blocks.length, itemsCreated: createdItems };
  });
};
