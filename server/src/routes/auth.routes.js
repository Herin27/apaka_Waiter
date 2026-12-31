import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { withoutTenantScope } from '../context/tenantContext.js';
import { hashToken } from '../services/setupLink.service.js';
import { Router } from 'express';
import { login, logout, getMe, changePassword } from '../controllers/auth.controller.js';
import { protect } from '../middleware/auth.js';
import { loginLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, changePasswordSchema } from '../utils/validators.js';

const router = Router();

router.post('/login', loginLimiter, validate(loginSchema), login);
router.post('/logout', logout);
router.post('/set-password', loginLimiter, asyncHandler(async (req, res) => {
  const { token, password } = req.body || {};
  if (typeof token !== 'string' || token.length !== 64 || String(password || '').length < 10) throw new ApiError(400, 'Use a password of at least 10 characters.');
  const passwordHash = await bcrypt.hash(String(password), 12);
  const user = await withoutTenantScope(() => User.findOneAndUpdate(
    { passwordSetupHash: hashToken(token), passwordSetupExpires: { $gt: new Date() } },
    { $set: { passwordHash, passwordChangedAt: new Date() }, $unset: { passwordSetupHash: 1, passwordSetupExpires: 1 } }
  ));
  if (!user) throw new ApiError(400, 'This link is used or expired. Ask for a new one.');
  res.json({ success: true });
}));
router.get('/me', protect, getMe);
router.post('/change-password', protect, validate(changePasswordSchema), changePassword);

export default router;
