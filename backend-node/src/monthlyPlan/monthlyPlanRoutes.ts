import { Router } from 'express';
import { authMiddleware } from '../middlewares/authMiddleware';
import * as MonthlyPlanController from './monthlyPlanController';
import { validate } from '../validation/validate';
import { periodQuery } from '../validation/common';
import { saveMonthPlanSchema } from './monthlyPlanSchema';

const router = Router();

router.get('/', authMiddleware, validate({ query: periodQuery }), MonthlyPlanController.getPlan);
router.put(
  '/',
  authMiddleware,
  validate({ query: periodQuery, body: saveMonthPlanSchema }),
  MonthlyPlanController.savePlan,
);
router.get(
  '/previous',
  authMiddleware,
  validate({ query: periodQuery }),
  MonthlyPlanController.getPreviousPlan,
);
router.get(
  '/history',
  authMiddleware,
  validate({ query: periodQuery }),
  MonthlyPlanController.getHistory,
);

export default router;
