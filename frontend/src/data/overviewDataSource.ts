import axios from '../api/axios';
import type { MonthTotals, OverviewData } from '../models/overview';

const API_URL = '/api/overview';

export const getStats = async (year: number, month: number): Promise<OverviewData> => {
  const { data } = await axios.get<OverviewData>(API_URL, { params: { month, year } });
  return data;
};

/** Solo los totales del mes (ingresos, gastos, ahorro y fondos para gastos). */
export const getMonthTotals = async (
  year: number,
  month: number,
  signal?: AbortSignal
): Promise<MonthTotals> => {
  const { data } = await axios.get<MonthTotals>(`${API_URL}/stats`, {
    params: { month, year },
    signal,
  });
  return data;
};
