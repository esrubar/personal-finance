import { Router } from 'express';
import * as controller from './overviewController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../validation/validate';
import { periodQuery } from '../validation/common';

const router = Router();

router.get(
  '/stats',
  authMiddleware,
  validate({ query: periodQuery }),
  controller.getMonthStatsHandler,
);
router.get('/', authMiddleware, validate({ query: periodQuery }), controller.getStats);

export default router;
