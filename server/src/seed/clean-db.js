import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { withoutTenantScope } from '../context/tenantContext.js';
import {
  ActivityLog,
  Announcement,
  BillingReminderLog,
  Branch,
  Category,
  Counter,
  Coupon,
  Customer,
  DailySummary,
  DataAccessLog,
  ErrorLog,
  Feedback,
  Ingredient,
  Lead,
  MenuItem,
  MenuTemplate,
  Order,
  Payment,
  Plan,
  PlatformInvoice,
  PlatformPayment,
  PlatformSetting,
  Restaurant,
  Subscription,
  SuperAdminAuditLog,
  SupportTicket,
  Table,
  TableSession,
  User,
  WaiterCall,
} from '../models/index.js';

const cleanDatabase = async () => {
  await connectDB();

  console.log('🧹 Wiping ALL temporary/demo data (hotels, branches, tables, menus, orders, billing, plans, templates & logs)...');
  await withoutTenantScope(async () => {
    const auditCollectionName = SuperAdminAuditLog.collection.name;
    const collections = await mongoose.connection.db.listCollections({ name: auditCollectionName }).toArray();

    await Promise.all([
      Restaurant.deleteMany({}),
      Branch.deleteMany({}),
      Table.deleteMany({}),
      Category.deleteMany({}),
      MenuItem.deleteMany({}),
      TableSession.deleteMany({}),
      Order.deleteMany({}),
      WaiterCall.deleteMany({}),
      Payment.deleteMany({}),
      Coupon.deleteMany({}),
      Feedback.deleteMany({}),
      Ingredient.deleteMany({}),
      Customer.deleteMany({}),
      ActivityLog.deleteMany({}),
      Counter.deleteMany({}),
      DailySummary.deleteMany({}),
      Lead.deleteMany({}),
      Plan.deleteMany({}),
      MenuTemplate.deleteMany({}),
      PlatformSetting.deleteMany({}),
      Subscription.deleteMany({}),
      PlatformInvoice.deleteMany({}),
      PlatformPayment.deleteMany({}),
      BillingReminderLog.deleteMany({}),
      DataAccessLog.deleteMany({}),
      ErrorLog.deleteMany({}),
      Announcement.deleteMany({}),
      SupportTicket.deleteMany({}),
      User.deleteMany({ role: { $ne: 'superadmin' } }),
    ]);

    if (collections.length > 0) {
      await mongoose.connection.db.dropCollection(auditCollectionName);
    }

    const email = (env.SUPERADMIN_EMAIL || 'owner@heryxstudio.in').trim().toLowerCase();
    const password = env.SUPERADMIN_PASSWORD || 'HeryxStudio@2026!';
    const passwordHash = await bcrypt.hash(password, 12);

    const existingSuper = await User.findOne({ email });
    if (existingSuper) {
      existingSuper.restaurantId = null;
      existingSuper.branchId = null;
      existingSuper.role = 'superadmin';
      existingSuper.superRole = existingSuper.superRole || 'OWNER';
      existingSuper.passwordHash = passwordHash;
      existingSuper.isActive = true;
      await existingSuper.save();
      console.log(`✅ Preserved Super Admin (${email}) [role: ${existingSuper.superRole}]`);
    } else {
      await User.create({
        restaurantId: null,
        branchId: null,
        name: 'HeryxStudio Owner',
        email,
        passwordHash,
        role: 'superadmin',
        superRole: 'OWNER',
        isActive: true,
      });
      console.log(`✅ Created Super Admin (${email}) [role: OWNER]`);
    }
  });

  console.log('✨ All temporary/demo data wiped! Only Super Admin account remains.');
  process.exit(0);
};

cleanDatabase().catch((err) => {
  console.error('❌ Failed to clean database:', err);
  process.exit(1);
});
