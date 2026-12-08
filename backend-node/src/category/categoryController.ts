import { Request, Response } from 'express';
import * as categoryService from './categoryService';
import { getUserName } from '../middlewares/authMiddleware';
import { IdParams } from '../validation/common';
import { CreateCategoryInput, UpdateCategoryInput } from './categorySchema';

export const create = async (req: Request<object, unknown, CreateCategoryInput>, res: Response) => {
  const category = await categoryService.createCategory(req.body, getUserName(req));
  res.status(201).json(category);
};

export const getAll = async (req: Request, res: Response) => {
  const categories = await categoryService.getCategories(getUserName(req));
  res.json(categories);
};

export const getEnabled = async (req: Request, res: Response) => {
  const categories = await categoryService.getEnabledCategories(getUserName(req));
  res.json(categories);
};

export const getById = async (req: Request<IdParams>, res: Response) => {
  const category = await categoryService.getCategoryById(req.params.id, getUserName(req));
  res.json(category);
};

export const update = async (
  req: Request<IdParams, unknown, UpdateCategoryInput>,
  res: Response,
) => {
  const category = await categoryService.updateCategory(req.params.id, req.body, getUserName(req));
  res.json(category);
};

export const remove = async (req: Request<IdParams>, res: Response) => {
  await categoryService.deleteCategory(req.params.id, getUserName(req));
  res.sendStatus(204);
};
