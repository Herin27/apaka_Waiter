import { connectDB } from "../src/config/db.js";
import { withoutTenantScope } from "../src/context/tenantContext.js";
import {
  ActivityLog,
  Branch,
  Category,
  Coupon,
  Customer,
  Feedback,
  Ingredient,
  MenuItem,
  Order,
  Payment,
  Restaurant,
  Table,
  TableSession,
  User,
  WaiterCall,
} from "../src/models/index.js";

const toSlug = (text, id) => {
  const base =
    String(text || "menu-item")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "menu-item";
  return `${base}-${String(id).slice(-6)}`;
};

const migrate = async () => {
  await connectDB();

  await withoutTenantScope(async () => {
    console.log("🔄 Starting multi-tenant restaurantId backfill migration...");

    const defaultRestaurant = await Restaurant.findOne().sort({ createdAt: 1 });
    const branches = await Branch.find().lean();
    const branchToRestaurant = new Map(
      branches.map((b) => [
        String(b._id),
        b.restaurantId || defaultRestaurant?._id,
      ]),
    );

    const branchModels = [
      { name: "User", model: User },
      { name: "Table", model: Table },
      { name: "Category", model: Category },
      { name: "MenuItem", model: MenuItem },
      { name: "TableSession", model: TableSession },
      { name: "Order", model: Order },
      { name: "WaiterCall", model: WaiterCall },
      { name: "Payment", model: Payment },
      { name: "Coupon", model: Coupon },
      { name: "Feedback", model: Feedback },
      { name: "Ingredient", model: Ingredient },
      { name: "ActivityLog", model: ActivityLog },
    ];

    for (const { name, model } of branchModels) {
      const candidates = await model
        .find({
          $or: [
            { restaurantId: { $exists: false } },
            { restaurantId: null },
            ...(name === "MenuItem"
              ? [{ slug: { $in: [null, ""] } }, { slug: { $exists: false } }]
              : []),
          ],
        })
        .lean();

      let updated = 0;
      for (const doc of candidates) {
        if (name === "User" && doc.role === "superadmin") continue;
        const rId =
          doc.restaurantId ||
          branchToRestaurant.get(String(doc.branchId)) ||
          defaultRestaurant?._id ||
          null;

        if (rId) {
          const patch = { restaurantId: rId };
          if (name === "MenuItem" && !doc.slug) {
            patch.slug = toSlug(doc.name?.en, doc._id);
          }
          await model.updateOne({ _id: doc._id }, { $set: patch });
          updated++;
        }
      }
      console.log(`✅ ${name}: backfilled ${updated} document(s)`);
    }

    if (defaultRestaurant) {
      const custRes = await Customer.updateMany(
        { $or: [{ restaurantId: { $exists: false } }, { restaurantId: null }] },
        { $set: { restaurantId: defaultRestaurant._id } },
      );
      console.log(
        `✅ Customer: backfilled ${custRes.modifiedCount || 0} document(s)`,
      );
    }
  });

  console.log("🎉 Migration complete!");
  process.exit(0);
};

migrate().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
