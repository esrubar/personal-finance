import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { createAuditable } from '../src/auditable/auditableService';
import { CategoryModel } from '../src/category/categoryModel';
import { ExpenseModel } from '../src/expense/expenseModel';
import { IncomeModel } from '../src/income/incomeModel';
import { SavingProjectModel } from '../src/savingProject/savingsProjectModel';
import { UserRole } from '../src/user/user';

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
  projectId?: Types.ObjectId;
  tempId?: string;
  userName?: string;
}) => {
  const { userName = USER, ...rest } = data;
  return ExpenseModel.create({
    realAmount: rest.amount,
    transactionDate: new Date(),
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
  userName?: string;
}) => {
  const { userName = USER, ...rest } = data;
  return IncomeModel.create({
    transactionDate: new Date(),
    description: 'Ingreso de prueba',
    ...rest,
    auditable: createAuditable(userName),
  });
};
