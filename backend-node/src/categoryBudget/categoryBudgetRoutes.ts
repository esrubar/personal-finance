import { Router } from 'express';
import * as controller from './categoryBudgetController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../validation/validate';
import { idParams } from '../validation/common';
import { createCategoryBudgetSchema, updateCategoryBudgetSchema } from './categoryBudgetSchema';

const router = Router();

router.post('/', authMiddleware, validate({ body: createCategoryBudgetSchema }), controller.create);
router.get('/', authMiddleware, controller.getAll);
router.put(
  '/:id',
  authMiddleware,
  validate({ params: idParams, body: updateCategoryBudgetSchema }),
  controller.update,
);
router.delete('/:id', authMiddleware, validate({ params: idParams }), controller.remove);

export default router;
