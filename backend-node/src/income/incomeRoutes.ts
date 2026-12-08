import { Router } from 'express';
import * as IncomeController from './incomeController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../validation/validate';
import { idParams } from '../validation/common';
import { createIncomeSchema, createIncomesSchema, updateIncomeSchema } from './incomeSchema';

const router = Router();

router.post(
  '/create-many',
  authMiddleware,
  validate({ body: createIncomesSchema }),
  IncomeController.createMany,
);
router.get('/', authMiddleware, IncomeController.getAll);
router.get('/:id', authMiddleware, validate({ params: idParams }), IncomeController.getById);
router.post('/', authMiddleware, validate({ body: createIncomeSchema }), IncomeController.create);
router.put(
  '/:id',
  authMiddleware,
  validate({ params: idParams, body: updateIncomeSchema }),
  IncomeController.update,
);
router.delete('/:id', authMiddleware, validate({ params: idParams }), IncomeController.remove);

export default router;
