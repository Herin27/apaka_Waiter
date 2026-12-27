import { sendSetupLink, unusableHash } from '../services/setupLink.service.js';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { SuperAdminAuditLog, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { withoutTenantScope } from '../context/tenantContext.js';
import { logSuperAction } from '../services/superAudit.service.js';

authenticator.options = { window: 1 };

const signSuperAccessToken = (user) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      type: 'SUPERADMIN_SESSION',
      role: 'superadmin',
      superRole: user.superRole || 'OWNER',
      tokenKind: 'access',
    },
    env.SUPER_JWT_SECRET,
    { expiresIn: env.SUPER_JWT_EXPIRES_IN || '2h' }
  );
};

const signSuperRefreshToken = (user) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      type: 'SUPERADMIN_SESSION',
      role: 'superadmin',
      superRole: user.superRole || 'OWNER',
      tokenKind: 'refresh',
    },
    env.SUPER_JWT_SECRET,
    { expiresIn: '7d' }
  );
};

const hashBackupCode = (code) => {
  return crypto.createHash('sha256').update(String(code).trim().toUpperCase()).digest('hex');
};

const generateBackupCodes = () => {
  const plainCodes = [];
  const hashedCodes = [];
  for (let i = 0; i < 8; i++) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plainCodes.push(formatted);
    hashedCodes.push(hashBackupCode(formatted));
  }
  return { plainCodes, hashedCodes };
};

const superCookieOptions = () => ({
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 2 * 60 * 60 * 1000,
  path: '/',
});

// POST /api/v1/super/auth/login
export const superLogin = asyncHandler(async (req, res, next) => {
  const { email, password, totpCode } = req.body;
  const normalizedEmail = String(email || '').trim().toLowerCase();

  const user = await withoutTenantScope(async () =>
    User.findOne({ email: normalizedEmail, role: 'superadmin' }).select(
      '+passwordHash +twoFactorSecret +twoFactorBackupCodes'
    )
  );

  if (!user || !user.isActive) {
    await logSuperAction(req, 'SUPER_LOGIN_FAILED', null, null, null, `Failed login for ${normalizedEmail}`);
    return next(new ApiError(401, 'Invalid super admin credentials.'));
  }

  const passwordValid = await bcrypt.compare(password || '', user.passwordHash);
  if (!passwordValid) {
    await logSuperAction(req, 'SUPER_LOGIN_FAILED', null, null, null, `Wrong password for ${normalizedEmail}`);
    return next(new ApiError(401, 'Invalid super admin credentials.'));
  }

  const requires2FA = Boolean(user.twoFactorEnabled || env.REQUIRE_SUPERADMIN_2FA);

  if (requires2FA) {
    if (!user.twoFactorEnabled && env.REQUIRE_SUPERADMIN_2FA) {
      // Mandatory 2FA setup required when REQUIRE_SUPERADMIN_2FA=true
      const tempToken = jwt.sign(
        { sub: user._id.toString(), type: 'SUPERADMIN_SESSION', setupRequired: true },
        env.SUPER_JWT_SECRET,
        { expiresIn: '15m' }
      );
      return res.status(200).json({
        success: true,
        data: {
          requires2FASetup: true,
          tempToken,
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
            superRole: user.superRole || 'OWNER',
          },
        },
      });
    }

    if (!totpCode) {
      await logSuperAction(req, 'SUPER_2FA_CHALLENGE', null, null, null, '2FA code missing on login');
      return res.status(200).json({
        success: true,
        data: {
          requires2FA: true,
          message: 'Two-factor authentication code required.',
        },
      });
    }

    const cleanCode = String(totpCode).trim().toUpperCase();
    const isTotpValid =
      user.twoFactorSecret && authenticator.check(cleanCode, user.twoFactorSecret);

    let isBackupValid = false;
    if (!isTotpValid && Array.isArray(user.twoFactorBackupCodes)) {
      const hashedAttempt = hashBackupCode(cleanCode);
      const idx = user.twoFactorBackupCodes.indexOf(hashedAttempt);
      if (idx > -1) {
        isBackupValid = true;
        user.twoFactorBackupCodes.splice(idx, 1);
        await withoutTenantScope(async () => user.save());
      }
    }

    if (!isTotpValid && !isBackupValid) {
      await logSuperAction(req, 'SUPER_2FA_FAILED', null, null, null, 'Invalid 2FA / backup code');
      return next(new ApiError(401, 'Invalid two-factor authentication code.'));
    }
  }

  const token = signSuperAccessToken(user);
  const refreshToken = signSuperRefreshToken(user);

  req.user = user;
  await logSuperAction(req, 'SUPER_LOGIN_SUCCESS', null, null, null, `Logged in via ${requires2FA ? '2FA' : 'password'}`);

  res
    .cookie('aw_super_token', token, superCookieOptions())
    .status(200)
    .json({
      success: true,
      data: {
        token,
        refreshToken,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          superRole: user.superRole || 'OWNER',
          twoFactorEnabled: Boolean(user.twoFactorEnabled),
        },
      },
    });
});

// POST /api/v1/super/auth/logout
export const superLogout = asyncHandler(async (req, res) => {
  if (req.user) {
    await logSuperAction(req, 'SUPER_LOGOUT', null, null, null, 'Super admin logged out');
  }

  res
    .clearCookie('aw_super_token', {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
      path: '/',
    })
    .status(200)
    .json({ success: true, data: { message: 'Logged out successfully.' } });
});

// POST /api/v1/super/auth/refresh
export const refreshSuperToken = asyncHandler(async (req, res, next) => {
  const refreshToken = req.body?.refreshToken;
  if (!refreshToken) {
    return next(new ApiError(400, 'Refresh token is required.'));
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.SUPER_JWT_SECRET);
  } catch {
    return next(new ApiError(401, 'Invalid or expired refresh token.'));
  }

  const user = await withoutTenantScope(async () =>
    User.findById(decoded.sub)
  );
  if (!user || !user.isActive || user.role !== 'superadmin') {
    return next(new ApiError(401, 'Super admin account unavailable.'));
  }

  const newAccessToken = signSuperAccessToken(user);
  res
    .cookie('aw_super_token', newAccessToken, superCookieOptions())
    .status(200)
    .json({ success: true, data: { token: newAccessToken } });
});

// GET /api/v1/super/auth/me
export const getSuperMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        superRole: req.user.superRole || 'OWNER',
        twoFactorEnabled: Boolean(req.user.twoFactorEnabled),
        require2FA: env.REQUIRE_SUPERADMIN_2FA,
      },
    },
  });
});

// POST /api/v1/super/auth/2fa/enable -> generates TOTP secret & QR code data URL
export const initSuper2FA = asyncHandler(async (req, res) => {
  const user = await withoutTenantScope(async () =>
    User.findById(req.user._id).select('+twoFactorTempSecret')
  );

  const secret = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(user.email, 'HeryxStudio Control Center', secret);
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl);

  user.twoFactorTempSecret = secret;
  await withoutTenantScope(async () => user.save());

  res.status(200).json({
    success: true,
    data: {
      secret,
      otpauthUrl,
      qrDataUrl,
    },
  });
});

// POST /api/v1/super/auth/2fa/verify -> verifies 6-digit code, activates 2FA & returns 8 one-time backup codes
export const verifyAndActivateSuper2FA = asyncHandler(async (req, res, next) => {
  const { code } = req.body;
  if (!code) {
    return next(new ApiError(400, '6-digit authenticator code is required.'));
  }

  const user = await withoutTenantScope(async () =>
    User.findById(req.user._id).select('+twoFactorTempSecret +twoFactorSecret +twoFactorBackupCodes')
  );

  const secretToVerify = user.twoFactorTempSecret || user.twoFactorSecret;
  if (!secretToVerify) {
    return next(new ApiError(400, 'Initialize 2FA first before verifying.'));
  }

  const valid = authenticator.check(String(code).trim(), secretToVerify);
  if (!valid) {
    return next(new ApiError(400, 'Invalid 2FA verification code.'));
  }

  const { plainCodes, hashedCodes } = generateBackupCodes();

  user.twoFactorSecret = secretToVerify;
  user.twoFactorTempSecret = '';
  user.twoFactorEnabled = true;
  user.twoFactorBackupCodes = hashedCodes;

  await withoutTenantScope(async () => user.save());
  await logSuperAction(req, 'SUPER_2FA_ENABLED', null, null, { twoFactorEnabled: true }, 'Enabled TOTP 2FA');

  res.status(200).json({
    success: true,
    data: {
      message: 'Two-factor authentication enabled. Save these 8 backup codes safely.',
      backupCodes: plainCodes,
    },
  });
});

// POST /api/v1/super/team -> OWNER only: create another superadmin team member (OWNER | FINANCE | SUPPORT)
export const createSuperTeamMember = asyncHandler(async (req, res, next) => {
  const { name, email, superRole = 'SUPPORT' } = req.body;

  if (!['OWNER', 'FINANCE', 'SUPPORT'].includes(superRole)) {
    return next(new ApiError(400, 'superRole must be OWNER, FINANCE, or SUPPORT.'));
  }

  if (!name || !email) {
    return next(new ApiError(400, 'Name and valid email are required.'));
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const exists = await withoutTenantScope(async () => User.findOne({ email: normalizedEmail }));
  if (exists) {
    return next(new ApiError(409, 'A user with this email already exists.'));
  }

  const passwordHash = await unusableHash();
  const member = await withoutTenantScope(async () =>
    User.create({
      restaurantId: null,
      branchId: null,
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'superadmin',
      superRole,
      isActive: true,
    })
  );

  await logSuperAction(
    req,
    'SUPER_TEAM_CREATE',
    null,
    null,
    { id: member._id, email: member.email, superRole: member.superRole },
    `Created superadmin team member with role ${superRole}`
  );
  const setupLink = await sendSetupLink(member);

  res.status(201).json({
    success: true,
    data: { setupLink,
      member: {
        id: member._id,
        name: member.name,
        email: member.email,
        superRole: member.superRole,
        isActive: member.isActive,
      },
    },
  });
});

// GET /api/v1/super/team -> OWNER only
export const listSuperTeamMembers = asyncHandler(async (_req, res) => {
  const members = await withoutTenantScope(async () =>
    User.find({ role: 'superadmin' })
      .select('name email superRole twoFactorEnabled isActive createdAt')
      .sort({ createdAt: 1 })
      .lean()
  );

  res.status(200).json({ success: true, data: { members } });
});

// GET /api/v1/super/audit-logs -> OWNER only, paginated & filterable
export const getSuperAuditLogs = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
  const filter = {};

  if (req.query.action) filter.action = String(req.query.action).trim();
  if (req.query.targetRestaurantId) filter.targetRestaurantId = req.query.targetRestaurantId;
  if (req.query.actorEmail) filter.actorEmail = new RegExp(String(req.query.actorEmail), 'i');

  const [logs, total] = await withoutTenantScope(async () =>
    Promise.all([
      SuperAdminAuditLog.find(filter)
        .sort({ timestamp: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      SuperAdminAuditLog.countDocuments(filter),
    ])
  );

  res.status(200).json({
    success: true,
    data: {
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
});

// PATCH /api/v1/super/team/:id -> OWNER only
export const updateSuperTeamMember = asyncHandler(async (req, res, next) => {
  const member = await withoutTenantScope(() => User.findOne({ _id: req.params.id, role: 'superadmin' }));
  if (!member) return next(new ApiError(404, 'Team member not found.'));
  if (String(member._id) === String(req.user._id) && req.body.isActive === false) {
    return next(new ApiError(400, 'You cannot deactivate your own account.'));
  }
  if (req.body.superRole && ['OWNER', 'FINANCE', 'SUPPORT'].includes(req.body.superRole)) {
    member.superRole = req.body.superRole;
  }
  if (typeof req.body.isActive === 'boolean') {
    member.isActive = req.body.isActive;
  }
  await withoutTenantScope(() => member.save());
  await logSuperAction(req, 'SUPER_TEAM_UPDATED', null, null, { id: member._id, email: member.email, superRole: member.superRole, isActive: member.isActive }, 'Updated superadmin team member');
  res.status(200).json({ success: true, data: { member } });
});
