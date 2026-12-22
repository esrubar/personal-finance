import { Request, Response } from 'express';
import {
  getLastMonthPlan,
  getMonthPlan,
  getPlanHistory,
  saveMonthPlan,
} from './monthlyPlanService';
import { getCurrentUser } from '../middlewares/authMiddleware';
import { PeriodQuery } from '../validation/common';
import { SaveMonthPlanInput } from './monthlyPlanSchema';

type PeriodRequest<Body = unknown> = Request<
  object,
  unknown,
  Body,
  Record<keyof PeriodQuery, string>
>;

/** Mes, año (ya validados por la ruta) y usuario de la petición (`?month=&year=`). */
const readParams = (req: PeriodRequest) => ({
  month: Number(req.query.month),
  year: Number(req.query.year),
  user: getCurrentUser(req),
});

export const getPreviousPlan = async (req: PeriodRequest, res: Response) => {
  res.json(await getLastMonthPlan(readParams(req)));
};

export const getHistory = async (req: PeriodRequest, res: Response) => {
  res.json(await getPlanHistory(readParams(req)));
};

export const getPlan = async (req: PeriodRequest, res: Response) => {
  res.json(await getMonthPlan(readParams(req)));
};

export const savePlan = async (req: PeriodRequest<SaveMonthPlanInput>, res: Response) => {
  res.json(await saveMonthPlan(readParams(req), req.body));
};
