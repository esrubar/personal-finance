import { Router } from 'express';
import * as controller from './categoryBudgetController';
import { authMiddleware } from '../middlewares/authMiddleware';

const router = Router();

router.post('/', authMiddleware, controller.create);
router.get('/', authMiddleware, controller.getAll);
router.put('/:id', authMiddleware, controller.update);
router.delete('/:id', authMiddleware, controller.remove);

export default router;
