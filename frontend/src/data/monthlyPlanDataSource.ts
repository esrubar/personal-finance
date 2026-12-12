import axios from '../api/axios';
import type { MonthPlanLine, PlanHistory, SaveMonthPlan } from '../models/monthlyPlan';

const API_URL = '/api/monthly-plan';

/** Plan del mes anterior al indicado, para copiarlo. */
export const getPreviousPlanning = async (
  year: number,
  month: number
): Promise<MonthPlanLine[]> => {
  const { data } = await axios.get<MonthPlanLine[]>(`${API_URL}/previous`, {
    params: { month, year },
  });
  return data;
};

/** Plan guardado del mes; lista vacía si el mes no tiene plan. */
export const getMonthPlan = async (
  year: number,
  month: number,
  signal?: AbortSignal
): Promise<MonthPlanLine[]> => {
  const { data } = await axios.get<MonthPlanLine[]>(API_URL, {
    params: { month, year },
    signal,
  });
  return data;
};

/** Lo previsto y lo gastado por categoría en los 3 últimos meses terminados antes del plan. */
export const getPlanHistory = async (
  year: number,
  month: number,
  signal?: AbortSignal
): Promise<PlanHistory> => {
  const { data } = await axios.get<PlanHistory>(`${API_URL}/history`, {
    params: { month, year },
    signal,
  });
  return data;
};

/** Guarda el plan del mes de una vez; si ya tenía plan, lo reemplaza. Devuelve el plan guardado. */
export const saveMonthPlan = async (
  year: number,
  month: number,
  plan: SaveMonthPlan
): Promise<MonthPlanLine[]> => {
  const { data } = await axios.put<MonthPlanLine[]>(API_URL, plan, {
    params: { month, year },
  });
  return data;
};
