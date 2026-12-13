import { Request, Response } from 'express';
import * as tagService from './tagService';
import { convertCategoryToTag } from './categoryToTag';
import { getTagSummary } from './tagSummary';
import { getUserName } from '../middlewares/authMiddleware';
import { IdParams } from '../validation/common';
import { ConvertCategoryInput, CreateTagInput, UpdateTagInput } from './tagSchema';

export const create = async (req: Request<object, unknown, CreateTagInput>, res: Response) => {
  const tag = await tagService.createTag(req.body, getUserName(req));
  res.status(201).json(tag);
};

export const getAll = async (req: Request, res: Response) => {
  const tags = await tagService.getTags(getUserName(req));
  res.json(tags);
};

export const getById = async (req: Request<IdParams>, res: Response) => {
  const tag = await tagService.getTagById(req.params.id, getUserName(req));
  res.json(tag);
};

export const getSummary = async (req: Request<IdParams>, res: Response) => {
  const summary = await getTagSummary(req.params.id, getUserName(req));
  res.json(summary);
};

export const createFromCategory = async (
  req: Request<object, unknown, ConvertCategoryInput>,
  res: Response,
) => {
  const result = await convertCategoryToTag(req.body, getUserName(req));
  res.json(result);
};

export const update = async (req: Request<IdParams, unknown, UpdateTagInput>, res: Response) => {
  const tag = await tagService.updateTag(req.params.id, req.body, getUserName(req));
  res.json(tag);
};

export const remove = async (req: Request<IdParams>, res: Response) => {
  await tagService.deleteTag(req.params.id, getUserName(req));
  res.sendStatus(204);
};
