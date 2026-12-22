import { Request, Response } from 'express';
import * as categoryBudgetService from './categoryBudgetService';
import { getCurrentUser } from '../middlewares/authMiddleware';
import { IdParams } from '../validation/common';
import { CreateCategoryBudgetInput, UpdateCategoryBudgetInput } from './categoryBudgetSchema';

export const create = async (
  req: Request<object, unknown, CreateCategoryBudgetInput>,
  res: Response,
) => {
  const categoryBudget = await categoryBudgetService.create(req.body, getCurrentUser(req));
  res.status(201).json(categoryBudget);
};

export const getAll = async (req: Request, res: Response) => {
  const categoryBudgets = await categoryBudgetService.getAll(getCurrentUser(req));
  res.status(200).json(categoryBudgets);
};

export const update = async (
  req: Request<IdParams, unknown, UpdateCategoryBudgetInput>,
  res: Response,
) => {
  const categoryBudget = await categoryBudgetService.updateCategoryBudget(
    req.params.id,
    req.body,
    getCurrentUser(req),
  );
  res.status(200).json(categoryBudget);
};

export const remove = async (req: Request<IdParams>, res: Response) => {
  await categoryBudgetService.deleteCategoryBudget(req.params.id, getCurrentUser(req));
  res.sendStatus(204);
};
