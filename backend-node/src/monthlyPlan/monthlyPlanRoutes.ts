import { Router } from 'express';
import { authMiddleware } from '../middlewares/authMiddleware';
import * as MonthlyPlanController from './monthlyPlanController';

const router = Router();

router.get('/:month/:year', authMiddleware, MonthlyPlanController.getPlan);
router.put('/:month/:year', authMiddleware, MonthlyPlanController.savePlan);
router.get('/:month/:year/previous', authMiddleware, MonthlyPlanController.getPreviousPlan);

export default router;
