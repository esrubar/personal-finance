import { Request, Response } from 'express';
import * as savingProjectService from './savingProjectService';
import { getUserName } from '../middlewares/authMiddleware';
import { IdParams } from '../validation/common';
import { CreateSavingProjectInput, UpdateSavingProjectInput } from './savingProjectSchema';

export const create = async (
  req: Request<object, unknown, CreateSavingProjectInput>,
  res: Response,
) => {
  const savingProject = await savingProjectService.createSavingProject(req.body, getUserName(req));
  res.status(201).json(savingProject);
};

export const getAll = async (req: Request, res: Response) => {
  const savingProjects = await savingProjectService.getSavingProjects(getUserName(req));
  res.json(savingProjects);
};

export const getById = async (req: Request<IdParams>, res: Response) => {
  const savingProject = await savingProjectService.getSavingProjectById(
    req.params.id,
    getUserName(req),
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
    getUserName(req),
  );
  res.json(savingProject);
};

export const remove = async (req: Request<IdParams>, res: Response) => {
  await savingProjectService.deleteSavingProject(req.params.id, getUserName(req));
  res.sendStatus(204);
};

export const getDetails = async (req: Request<IdParams>, res: Response) => {
  const savingProject = await savingProjectService.getSavingProjectWithEntries(
    req.params.id,
    getUserName(req),
  );
  res.status(201).json(savingProject);
};
