import { Request, Response } from 'express';
import * as savingProjectService from './savingProjectService';
import { getCurrentUser } from '../middlewares/authMiddleware';
import { IdParams } from '../validation/common';
import { CreateSavingProjectInput, UpdateSavingProjectInput } from './savingProjectSchema';

export const create = async (
  req: Request<object, unknown, CreateSavingProjectInput>,
  res: Response,
) => {
  const savingProject = await savingProjectService.createSavingProject(
    req.body,
    getCurrentUser(req),
  );
  res.status(201).json(savingProject);
};

export const getAll = async (req: Request, res: Response) => {
  const savingProjects = await savingProjectService.getSavingProjects(getCurrentUser(req));
  res.json(savingProjects);
};

export const getById = async (req: Request<IdParams>, res: Response) => {
  const savingProject = await savingProjectService.getSavingProjectById(
    req.params.id,
    getCurrentUser(req),
  );
  res.json(savingProject);
};

export const update = async (
  req: Request<IdParams, unknown, UpdateSavingProjectInput>,
  res: Response,
) => {
  const savingProject = await savingProjectService.updateSavingProject(
    req.params.id,
    req.body,
    getCurrentUser(req),
  );
  res.json(savingProject);
};

export const remove = async (req: Request<IdParams>, res: Response) => {
  await savingProjectService.deleteSavingProject(req.params.id, getCurrentUser(req));
  res.sendStatus(204);
};

export const getDetails = async (req: Request<IdParams>, res: Response) => {
  const savingProject = await savingProjectService.getSavingProjectWithEntries(
    req.params.id,
    getCurrentUser(req),
  );
  res.status(201).json(savingProject);
};
