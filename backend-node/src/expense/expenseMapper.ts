import { PaginatedExpense } from './expenseDTO';

/**
 * Convierte un gasto del aggregate del listado (con `category` y `projectId` ya resueltos,
 * `incomes` vinculados y `realAmount`) al DTO que recibe el frontend.
 */
export const mapToPaginatedExpense = (expense: any): PaginatedExpense => ({
  _id: expense._id,
  amount: expense.amount,
  realAmount: expense.realAmount ?? expense.amount,
  incomes: (expense.incomes ?? []).map((income: any) => ({
    _id: income._id.toString(),
    amount: income.amount,
    description: income.description,
    linkedExpenseId: income.linkedExpenseId?.toString(),
  })),
  category: {
    _id: expense.category._id,
    name: expense.category.name,
  },
  savingProject: expense.projectId
    ? {
        _id: expense.projectId._id,
        name: expense.projectId.name,
        amount: expense.projectId.amount,
      }
    : undefined,
  description: expense.description,
  transactionDate: expense.transactionDate,
});
