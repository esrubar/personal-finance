import { getLastMonthPlan, getMonthPlan, saveMonthPlan } from './monthlyPlanService';
import { Response } from 'express';

/** Mes, año y usuario de la petición (`/:month/:year`). */
const readParams = (req: any) => ({
  month: Number(req.params.month),
  year: Number(req.params.year),
  userName: req.user.name,
});

export const getPreviousPlan = async (req: any, res: Response) => {
  res.json(await getLastMonthPlan(readParams(req)));
};

export const getPlan = async (req: any, res: Response) => {
  res.json(await getMonthPlan(readParams(req)));
};

export const savePlan = async (req: any, res: Response) => {
  res.json(await saveMonthPlan(readParams(req), req.body));
};
