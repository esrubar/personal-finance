import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { ownedBy } from '../src/auditable/auditableService';
import { CategoryModel } from '../src/category/categoryModel';
import { ExpenseModel } from '../src/expense/expenseModel';
import { IncomeModel } from '../src/income/incomeModel';
import { SavingProjectModel } from '../src/savingProject/savingProjectModel';
import { toTagNameKey } from '../src/tag/tag';
import { TagModel } from '../src/tag/tagModel';
import { CurrentUser, UserRole } from '../src/user/user';
import { today } from '../src/utils/dateUtils';

/**
 * Día de calendario `AAAA-MM-DD` tal y como se guardan las fechas de los movimientos (00:00 UTC).
 */
export const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

/** Usuario de sesión con un `_id` nuevo. */
export const testUser = (name: string): CurrentUser => ({ _id: new Types.ObjectId(), name });

export const USER = testUser('alice');
export const OTHER_USER = testUser('bob');

/** Devuelve el valor de la cabecera Cookie con un JWT válido para el usuario indicado. */
export const authCookie = (user = USER, role: UserRole = UserRole.USER) => {
  const token = jwt.sign(
    { _id: user._id.toString(), name: user.name, role },
    process.env.JWT_SECRET!,
  );
  return `access_token=${token}`;
};

export const createCategory = (name = 'Comida', user = USER) =>
  CategoryModel.create({ name, ...ownedBy(user) });

export const createTag = (name = 'Oporto', user = USER) =>
  TagModel.create({ name, nameKey: toTagNameKey(name), ...ownedBy(user) });

export const createSavingProject = (amount = 1000, user = USER) =>
  SavingProjectModel.create({
    name: 'Vacaciones',
    amount,
    status: 'active',
    ...ownedBy(user),
  });

export const createExpenseDoc = (data: {
  amount: number;
  category: Types.ObjectId;
  transactionDate?: Date;
  description?: string;
  tagIds?: Types.ObjectId[];
  projectId?: Types.ObjectId;
  tempId?: string;
  user?: CurrentUser;
}) => {
  const { user = USER, ...rest } = data;
  return ExpenseModel.create({
    realAmount: rest.amount,
    transactionDate: today(),
    description: 'Gasto de prueba',
    ...rest,
    ...ownedBy(user),
  });
};

export const createIncomeDoc = (data: {
  amount: number;
  category: Types.ObjectId;
  linkedExpenseId?: Types.ObjectId;
  transactionDate?: Date;
  description?: string;
  tagIds?: Types.ObjectId[];
  user?: CurrentUser;
}) => {
  const { user = USER, ...rest } = data;
  return IncomeModel.create({
    transactionDate: today(),
    description: 'Ingreso de prueba',
    ...rest,
    ...ownedBy(user),
  });
};
