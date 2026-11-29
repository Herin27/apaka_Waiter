import bcrypt from 'bcryptjs';
import { Restaurant, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logActivity } from '../services/activityLog.service.js';
import { withoutTenantScope } from '../context/tenantContext.js';
import { ROLE_DEFAULT_SCREENS } from '../utils/screenPermissions.js';

const formatStaff = (user) => ({
  id: user._id,
  restaurantId: user.restaurantId,
  branchId: user.branchId,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  allowedScreens: Array.isArray(user.allowedScreens)
    ? user.allowedScreens
    : ROLE_DEFAULT_SCREENS[user.role] || [],
  isActive: user.isActive,
  assignedTables: user.assignedTables,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const listStaff = asyncHandler(async (req, res) => {
  const filter = { ...req.scopeFilter };

  if (req.query.role) {
    filter.role = req.query.role;
  }
  if (req.query.isActive !== undefined) {
    filter.isActive = req.query.isActive === 'true';
  }

  const staff = await User.find(filter)
    .populate('assignedTables', 'name section')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: {
      count: staff.length,
      staff: staff.map(formatStaff),
    },
  });
});

export const createStaff = asyncHandler(async (req, res, next) => {
  const { name, email, phone, password, role, branchId, assignedTables, allowedScreens } = req.body;

  if (role === 'superadmin' && req.user.role !== 'superadmin') {
    return next(new ApiError(403, 'Admins are not permitted to create superadmin accounts.'));
  }

  const normalizedEmail = String(email || '').trim().toLowerCase();
  const existing = await withoutTenantScope(() => User.findOne({ email: normalizedEmail }));
  if (existing) {
    return next(new ApiError(409, 'A staff member with this email/username already exists.'));
  }

  const targetBranchId =
    req.user.role === 'superadmin' ? branchId || req.user.branchId : req.user.branchId;

  if (!targetBranchId && role !== 'superadmin') {
    return next(new ApiError(400, 'branchId is required for branch staff.'));
  }

  // Clamp requested allowedScreens to the restaurant's permitted screens when created by hotel admin
  let finalScreens = Array.isArray(allowedScreens) && allowedScreens.length > 0
    ? allowedScreens
    : ROLE_DEFAULT_SCREENS[role] || ['waiter'];

  if (req.user.role !== 'superadmin' && req.user.restaurantId) {
    const rest = await withoutTenantScope(() =>
      Restaurant.findById(req.user.restaurantId).select('allowedScreens').lean()
    );
    if (Array.isArray(rest?.allowedScreens) && rest.allowedScreens.length > 0) {
      const allowedSet = new Set(rest.allowedScreens);
      finalScreens = finalScreens.filter((s) => allowedSet.has(s));
    }
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const newStaff = await User.create({
    restaurantId: req.user.restaurantId,
    branchId: targetBranchId,
    name: String(name).trim(),
    email: normalizedEmail,
    phone: String(phone || '').trim(),
    passwordHash,
    role,
    allowedScreens: finalScreens,
    isActive: true,
    assignedTables,
  });

  await logActivity({
    branchId: targetBranchId,
    userId: req.user._id,
    actorRole: req.user.role,
    action: 'STAFF_CREATED',
    entityType: 'User',
    entityId: newStaff._id,
    details: { createdEmail: newStaff.email, role: newStaff.role, allowedScreens: finalScreens },
  });

  res.status(201).json({
    success: true,
    data: {
      staff: formatStaff(newStaff),
    },
  });
});

export const updateStaff = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { name, email, phone, password, role, isActive, assignedTables, allowedScreens } = req.body;

  if (role === 'superadmin' && req.user.role !== 'superadmin') {
    return next(new ApiError(403, 'Admins are not permitted to assign the superadmin role.'));
  }

  const staffMember = await User.findOne({ _id: id, ...req.scopeFilter });
  if (!staffMember) {
    return next(new ApiError(404, 'Staff member not found in your branch.'));
  }

  if (staffMember.role === 'superadmin' && req.user.role !== 'superadmin') {
    return next(new ApiError(403, 'Cannot modify a superadmin account.'));
  }

  if (String(staffMember._id) === String(req.user._id) && isActive === false) {
    return next(new ApiError(400, 'You cannot deactivate your own account.'));
  }

  const changedFields = [];

  if (name !== undefined) {
    staffMember.name = String(name).trim();
    changedFields.push('name');
  }
  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (normalizedEmail && normalizedEmail !== staffMember.email) {
      const dup = await withoutTenantScope(() =>
        User.findOne({ email: normalizedEmail, _id: { $ne: staffMember._id } })
      );
      if (dup) {
        return next(new ApiError(409, 'Another account is already using this email/username.'));
      }
      staffMember.email = normalizedEmail;
      changedFields.push('email');
    }
  }
  if (phone !== undefined) {
    staffMember.phone = phone;
    changedFields.push('phone');
  }
  if (role !== undefined) {
    staffMember.role = role;
    changedFields.push('role');
  }
  if (Array.isArray(allowedScreens)) {
    let nextScreens = allowedScreens;
    if (req.user.role !== 'superadmin' && req.user.restaurantId) {
      const rest = await withoutTenantScope(() =>
        Restaurant.findById(req.user.restaurantId).select('allowedScreens').lean()
      );
      if (Array.isArray(rest?.allowedScreens) && rest.allowedScreens.length > 0) {
        const allowedSet = new Set(rest.allowedScreens);
        nextScreens = nextScreens.filter((s) => allowedSet.has(s));
      }
    }
    staffMember.allowedScreens = nextScreens;
    changedFields.push('allowedScreens');
  }
  if (isActive !== undefined) {
    staffMember.isActive = isActive;
    changedFields.push('isActive');
  }
  if (assignedTables !== undefined) {
    staffMember.assignedTables = assignedTables;
    changedFields.push('assignedTables');
  }
  if (password !== undefined && String(password).trim().length >= 6) {
    staffMember.passwordHash = await bcrypt.hash(String(password).trim(), 10);
    changedFields.push('password');
  }

  await staffMember.save();

  await logActivity({
    branchId: staffMember.branchId || req.user.branchId,
    userId: req.user._id,
    actorRole: req.user.role,
    action: 'STAFF_UPDATED',
    entityType: 'User',
    entityId: staffMember._id,
    details: { targetEmail: staffMember.email, changedFields },
  });

  res.status(200).json({
    success: true,
    data: {
      staff: formatStaff(staffMember),
    },
  });
});

export const deactivateStaff = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (String(id) === String(req.user._id)) {
    return next(new ApiError(400, 'You cannot deactivate your own account.'));
  }

  const staffMember = await User.findOne({ _id: id, ...req.scopeFilter });
  if (!staffMember) {
    return next(new ApiError(404, 'Staff member not found in your branch.'));
  }

  if (staffMember.role === 'superadmin' && req.user.role !== 'superadmin') {
    return next(new ApiError(403, 'Cannot deactivate a superadmin account.'));
  }

  staffMember.isActive = false;
  await staffMember.save();

  await logActivity({
    branchId: staffMember.branchId || req.user.branchId,
    userId: req.user._id,
    actorRole: req.user.role,
    action: 'STAFF_DEACTIVATED',
    entityType: 'User',
    entityId: staffMember._id,
    details: { targetEmail: staffMember.email },
  });

  res.status(200).json({
    success: true,
    data: {
      message: 'Staff member deactivated successfully.',
      staff: formatStaff(staffMember),
    },
  });
});
