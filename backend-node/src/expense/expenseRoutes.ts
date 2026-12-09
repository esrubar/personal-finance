import { Router } from 'express';
import * as ExpenseController from './expenseController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../validation/validate';
import { idParams, periodQuery } from '../validation/common';
import {
  categoryParams,
  createExpenseSchema,
  createExpensesSchema,
  descriptionQuery,
  updateExpenseSchema,
} from './expenseSchema';

const router = Router();

router.get(
  '/monthly-totals',
  authMiddleware,
  validate({ query: periodQuery }),
  ExpenseController.getMensualExpenses,
);
router.post(
  '/create-many',
  authMiddleware,
  validate({ body: createExpensesSchema }),
  ExpenseController.createMany,
);
router.get(
  '/by-description',
  authMiddleware,
  validate({ query: descriptionQuery }),
  ExpenseController.getExpensesByDescription,
);
router.get('/', authMiddleware, ExpenseController.getFiltered);
router.get('/:id', authMiddleware, validate({ params: idParams }), ExpenseController.getById);
router.get(
  '/by-category/:categoryId',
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
