import { Request, Response } from 'express';
import * as expenseService from './expenseService';
import { MensualExpenseDTO } from './expenseDTO';
import { getUserName } from '../middlewares/authMiddleware';
import { IdParams, PeriodQuery } from '../validation/common';
import {
  CategoryParams,
  CreateExpenseInput,
  CreateExpensesInput,
  DescriptionQuery,
  UpdateExpenseInput,
} from './expenseSchema';

export const create = async (req: Request<object, unknown, CreateExpenseInput>, res: Response) => {
  const expense = await expenseService.createExpense(req.body, getUserName(req));
  res.status(201).json(expense);
};

export const createMany = async (
  req: Request<object, unknown, CreateExpensesInput>,
  res: Response,
) => {
  const expenses = await expenseService.createExpenses(req.body, getUserName(req));
  res.status(201).json(expenses);
};

export const getFiltered = async (req: Request, res: Response) => {
  const list = await expenseService.getFilteredExpenses(req.query, getUserName(req));
  res.json(list);
};

export const getById = async (req: Request<IdParams>, res: Response) => {
  const expense = await expenseService.getExpenseById(req.params.id, getUserName(req));
  res.json(expense);
};

export const update = async (
  req: Request<IdParams, unknown, UpdateExpenseInput>,
  res: Response,
) => {
  const expense = await expenseService.updateExpense(req.params.id, req.body, getUserName(req));
  res.json(expense);
};

export const remove = async (req: Request<IdParams>, res: Response) => {
  await expenseService.deleteExpense(req.params.id, getUserName(req));
  res.sendStatus(204);
};

/** `validate` ya ha comprobado el mes y el año; llegan como texto en la ruta. */
export const getMensualExpenses = async (
  req: Request<object, unknown, unknown, Record<keyof PeriodQuery, string>>,
  res: Response,
) => {
  const expenses: MensualExpenseDTO[] = await expenseService.getMensualExpenses(
    Number(req.query.month),
    Number(req.query.year),
    getUserName(req),
  );
  res.json(expenses);
};

export const getExpensesByDescription = async (
  req: Request<object, unknown, unknown, DescriptionQuery>,
  res: Response,
) => {
  const expense = await expenseService.getExpensesByDescription(
    req.query.description,
    getUserName(req),
  );
  res.json(expense);
};

export const getExpensesByCategory = async (req: Request<CategoryParams>, res: Response) => {
  const expenses = await expenseService.getExpensesByCategory(
    req.params.categoryId,
    getUserName(req),
  );
  res.json(expenses);
};
