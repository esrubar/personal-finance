import { Router } from 'express';
import * as ExpenseController from './expenseController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../validation/validate';
import { idParams, periodParams } from '../validation/common';
import {
  categoryParams,
  createExpenseSchema,
  createExpensesSchema,
  updateExpenseSchema,
} from './expenseSchema';

const router = Router();

router.get(
  '/getMensualExpenses/:month/:year',
  authMiddleware,
  validate({ params: periodParams }),
  ExpenseController.getMensualExpenses,
);
router.post(
  '/create-many',
  authMiddleware,
  validate({ body: createExpensesSchema }),
  ExpenseController.createMany,
);
router.get(
  '/byDescription/:description',
  authMiddleware,
  ExpenseController.getExpensesByDescription,
);
router.get('/', authMiddleware, ExpenseController.getFiltered);
router.get('/:id', authMiddleware, validate({ params: idParams }), ExpenseController.getById);
router.get(
  '/byCategory/:categoryId',
  authMiddleware,
  validate({ params: categoryParams }),
  ExpenseController.getExpensesByCategory,
);
router.post('/', authMiddleware, validate({ body: createExpenseSchema }), ExpenseController.create);
router.put(
  '/:id',
  authMiddleware,
  validate({ params: idParams, body: updateExpenseSchema }),
  ExpenseController.update,
);
router.delete('/:id', authMiddleware, validate({ params: idParams }), ExpenseController.remove);

export default router;
