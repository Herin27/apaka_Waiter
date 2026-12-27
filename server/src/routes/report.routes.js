import { Router } from 'express';
import { getZReport } from '../controllers/billing.controller.js';
import { protect, authorize, branchScope } from '../middleware/auth.js';

import { REPORTS, makeContext } from './reports.data.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';

const router = Router();

router.use(protect, branchScope);

router.get('/z-report', authorize('cashier', 'admin', 'superadmin'), getZReport);

router.get('/list', authorize('admin', 'superadmin'), (_req, res) => {
  res.json({ success: true, data: { reports: Object.entries(REPORTS).map(([id, [group, name]]) => ({ id, group, name })) } });
});

router.get('/run/:id', authorize('admin', 'superadmin'), asyncHandler(async (req, res) => {
  const report = REPORTS[req.params.id];
  if (!report) throw new ApiError(404, 'Report not found.');
  const range = {
    $gte: new Date(`${req.query.from}T00:00:00.000+05:30`),
    $lte: new Date(`${req.query.to}T23:59:59.999+05:30`),
  };
  if (Number.isNaN(+range.$gte) || Number.isNaN(+range.$lte)) throw new ApiError(400, 'Choose valid dates.');
  const rows = await report[2](makeContext(req.scopeFilter, range), range);
  res.json({ success: true, data: { rows } });
}));

export default router;
