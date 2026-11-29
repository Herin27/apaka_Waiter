import { Router } from 'express';
import {
  superLogin,
  superLogout,
  refreshSuperToken,
  getSuperMe,
  initSuper2FA,
  verifyAndActivateSuper2FA,
  createSuperTeamMember,
  listSuperTeamMembers,
  updateSuperTeamMember,
  getSuperAuditLogs,
} from '../controllers/superAuth.controller.js';
import { superLoginLimiter } from '../middleware/rateLimiter.js';
import { protectSuper, requireSuperRole } from '../middleware/superAuth.js';

const router = Router();

router.post('/auth/login', superLoginLimiter, superLogin);
router.post('/auth/refresh', refreshSuperToken);
router.post('/auth/logout', protectSuper, superLogout);
router.get('/auth/me', protectSuper, getSuperMe);

router.post('/auth/2fa/enable', protectSuper, initSuper2FA);
router.post('/auth/2fa/verify', protectSuper, verifyAndActivateSuper2FA);

router.get('/team', protectSuper, requireSuperRole('OWNER'), listSuperTeamMembers);
router.post('/team', protectSuper, requireSuperRole('OWNER'), createSuperTeamMember);
router.patch('/team/:id', protectSuper, requireSuperRole('OWNER'), updateSuperTeamMember);

router.get('/audit-logs', protectSuper, requireSuperRole('OWNER'), getSuperAuditLogs);

export default router;
