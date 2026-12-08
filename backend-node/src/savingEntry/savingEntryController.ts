import { Request, Response } from 'express';
import * as savingEntryService from './savingEntryService';
import { getUserName } from '../middlewares/authMiddleware';
import { CreateSavingEntryInput } from './savingEntrySchema';

export const create = async (
  req: Request<object, unknown, CreateSavingEntryInput>,
  res: Response,
) => {
  const savingEntry = await savingEntryService.createSavingEntry(req.body, getUserName(req));
  res.status(201).json(savingEntry);
};
