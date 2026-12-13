import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { createAuditable } from '../src/auditable/auditableService';
import { CategoryModel } from '../src/category/categoryModel';
import { ExpenseModel } from '../src/expense/expenseModel';
import { IncomeModel } from '../src/income/incomeModel';
import { SavingProjectModel } from '../src/savingProject/savingProjectModel';
import { toTagNameKey } from '../src/tag/tag';
import { TagModel } from '../src/tag/tagModel';
import { UserRole } from '../src/user/user';
import { today } from '../src/utils/dateUtils';

/**
 * Día de calendario `AAAA-MM-DD` tal y como se guardan las fechas de los movimientos (00:00 UTC).
 */
export const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

export const USER = 'alice';
export const OTHER_USER = 'bob';

/** Devuelve el valor de la cabecera Cookie con un JWT válido para el usuario indicado. */
export const authCookie = (name = USER, role: UserRole = UserRole.USER) => {
  const token = jwt.sign(
    { _id: new Types.ObjectId().toString(), name, role },
    process.env.JWT_SECRET!,
  );
  return `access_token=${token}`;
};

export const createCategory = (name = 'Comida', userName = USER) =>
  CategoryModel.create({ name, auditable: createAuditable(userName) });

export const createTag = (name = 'Oporto', userName = USER) =>
  TagModel.create({ name, nameKey: toTagNameKey(name), auditable: createAuditable(userName) });

export const createSavingProject = (amount = 1000, userName = USER) =>
  SavingProjectModel.create({
    name: 'Vacaciones',
    amount,
    status: 'active',
    auditable: createAuditable(userName),
  });

export const createExpenseDoc = (data: {
  amount: number;
  category: Types.ObjectId;
  transactionDate?: Date;
  description?: string;
  tagIds?: Types.ObjectId[];
  projectId?: Types.ObjectId;
  tempId?: string;
  userName?: string;
}) => {
  const { userName = USER, ...rest } = data;
  return ExpenseModel.create({
    realAmount: rest.amount,
    transactionDate: today(),
    description: 'Gasto de prueba',
    ...rest,
    auditable: createAuditable(userName),
  });
};

export const createIncomeDoc = (data: {
  amount: number;
  category: Types.ObjectId;
  linkedExpenseId?: Types.ObjectId;
  transactionDate?: Date;
  description?: string;
  tagIds?: Types.ObjectId[];
  userName?: string;
}) => {
  const { userName = USER, ...rest } = data;
  return IncomeModel.create({
    transactionDate: today(),
    description: 'Ingreso de prueba',
    ...rest,
    auditable: createAuditable(userName),
  });
};
