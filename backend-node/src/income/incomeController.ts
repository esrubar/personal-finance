import { Request, Response } from 'express';
import * as incomeService from './incomeService';
import { getCurrentUser } from '../middlewares/authMiddleware';
import { IdParams } from '../validation/common';
import { CreateIncomeInput, CreateIncomesInput, UpdateIncomeInput } from './incomeSchema';

export const create = async (req: Request<object, unknown, CreateIncomeInput>, res: Response) => {
  const income = await incomeService.createIncome(req.body, getCurrentUser(req));
  res.status(201).json(income);
};

export const createMany = async (
  req: Request<object, unknown, CreateIncomesInput>,
  res: Response,
) => {
  const incomes = await incomeService.createIncomes(req.body, getCurrentUser(req));
  res.status(201).json(incomes);
};

export const getAll = async (req: Request, res: Response) => {
  const list = await incomeService.getIncomes(req.query, getCurrentUser(req));
  res.json(list);
};

export const getById = async (req: Request<IdParams>, res: Response) => {
  const income = await incomeService.getIncomesById(req.params.id, getCurrentUser(req));
  res.json(income);
};

export const update = async (req: Request<IdParams, unknown, UpdateIncomeInput>, res: Response) => {
  const income = await incomeService.updateIncome(req.params.id, req.body, getCurrentUser(req));
  res.json(income);
};

export const remove = async (req: Request<IdParams>, res: Response) => {
  await incomeService.deleteIncome(req.params.id, getCurrentUser(req));
  res.sendStatus(204);
};
