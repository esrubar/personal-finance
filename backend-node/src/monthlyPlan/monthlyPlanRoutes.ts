import { Router } from 'express';
import { authMiddleware } from '../middlewares/authMiddleware';
import * as MonthlyPlanController from './monthlyPlanController';
import { validate } from '../validation/validate';
import { periodParams } from '../validation/common';
import { saveMonthPlanSchema } from './monthlyPlanSchema';

const router = Router();

router.get(
  '/:month/:year',
  authMiddleware,
  validate({ params: periodParams }),
  MonthlyPlanController.getPlan,
);
router.put(
  '/:month/:year',
  authMiddleware,
  validate({ params: periodParams, body: saveMonthPlanSchema }),
  MonthlyPlanController.savePlan,
);
router.get(
  '/:month/:year/previous',
  authMiddleware,
  validate({ params: periodParams }),
  MonthlyPlanController.getPreviousPlan,
);

export default router;
