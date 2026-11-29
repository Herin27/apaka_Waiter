import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { withoutTenantScope } from '../context/tenantContext.js';

const isStrongPassword = (pwd) => {
  return (
    typeof pwd === 'string' &&
    pwd.length >= 12 &&
    /[A-Z]/.test(pwd) &&
    /[a-z]/.test(pwd) &&
    /[0-9]/.test(pwd) &&
    /[^A-Za-z0-9]/.test(pwd)
  );
};

const seedSuperAdmin = async () => {
  const email = (env.SUPERADMIN_EMAIL || 'owner@heryxstudio.in').trim().toLowerCase();
  const password = env.SUPERADMIN_PASSWORD || 'HeryxStudio@2026!';

  if (!isStrongPassword(password)) {
    console.error(
      '❌ Refusing weak SUPERADMIN_PASSWORD. Password must be 12+ chars with uppercase, lowercase, number, and symbol.'
    );
    process.exit(1);
  }

  await connectDB();

  await withoutTenantScope(async () => {
    const existing = await User.findOne({ email });
    const passwordHash = await bcrypt.hash(password, 12);

    if (existing) {
      existing.restaurantId = null;
      existing.branchId = null;
      existing.role = 'superadmin';
      existing.superRole = existing.superRole || 'OWNER';
      existing.passwordHash = passwordHash;
      existing.isActive = true;
      await existing.save();
      console.log(`✅ Updated HeryxStudio Super Admin (${email}) [role: ${existing.superRole}]`);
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
      console.log(`✅ Created HeryxStudio Super Admin (${email}) [role: OWNER]`);
    }
  });

  process.exit(0);
};

seedSuperAdmin().catch((err) => {
  console.error('❌ Failed to seed superadmin:', err);
  process.exit(1);
});
