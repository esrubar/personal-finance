import { Response } from 'express';
import * as categoryBudgetService from './categoryBudgetService';

export const create = async (req: any, res: Response) => {
  const user = req.user;
  const categoryBudget = await categoryBudgetService.create(req.body, user.name);
  res.status(201).json(categoryBudget);
};

export const getAll = async (req: any, res: Response) => {
  const user = req.user;
  const categoryBudgets = await categoryBudgetService.getAll(user.name);
  res.status(200).json(categoryBudgets);
};

export const update = async (req: any, res: Response) => {
  const user = req.user;
  const categoryBudget = await categoryBudgetService.updateCategoryBudget(
    req.params.id,
    req.body,
    user.name,
  );
  res.status(200).json(categoryBudget);
};

export const remove = async (req: any, res: Response) => {
  const user = req.user;
  await categoryBudgetService.deleteCategoryBudget(req.params.id, user.name);
  res.sendStatus(204);
};
