import { ClientSession, Types } from 'mongoose';
import { ExpenseModel } from './expenseModel';
import { IncomeModel } from '../income/incomeModel';
import { adjustProjectBalance, roundToCents } from '../savingProject/projectBalance';
import { CurrentUser } from '../user/user';

/** Gasto real: importe menos los ingresos vinculados. */
export const calculateRealAmount = async (
  expense: { _id: Types.ObjectId; amount: number },
  session: ClientSession,
): Promise<number> => {
  const [linked] = await IncomeModel.aggregate<{ total: number }>([
    { $match: { linkedExpenseId: expense._id } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]).session(session);
  return roundToCents(expense.amount - (linked?.total ?? 0));
};

/**
 * Recalcula el `realAmount` de un gasto tras cambiar sus ingresos vinculados y aplica la
 * diferencia al saldo de su proyecto de ahorro. Se llama después de guardar el ingreso, en su misma
 * transacción. Devuelve `false` si el gasto no existe o es de otro usuario.
 */
export const syncExpenseBalance = async (
  expenseId: Types.ObjectId | string,
  user: CurrentUser,
  session: ClientSession,
): Promise<boolean> => {
  const expense = await ExpenseModel.findOne({
    _id: expenseId,
    userId: user._id,
  }).session(session);
  if (!expense) return false;

  const realAmount = await calculateRealAmount(expense, session);
  const delta = expense.realAmount - realAmount;
  if (delta === 0) return true;

  await ExpenseModel.updateOne({ _id: expense._id }, { $set: { realAmount } }, { session });
  if (expense.projectId) await adjustProjectBalance(expense.projectId, delta, user, session);
  return true;
};
