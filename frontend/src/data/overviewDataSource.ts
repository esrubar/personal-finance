import axios from '../api/axios';
import type { MonthStats, OverviewData } from '../models/overview';

const API_URL = '/api/overview';

export const getStats = async (year: number, month: number): Promise<OverviewData> => {
  const { data } = await axios.get<OverviewData>(API_URL, { params: { month, year } });
  return data;
};

/** Solo los totales del mes y sus gastos por categoría. */
export const getMonthTotals = async (
  year: number,
  month: number,
  signal?: AbortSignal
): Promise<MonthStats> => {
  const { data } = await axios.get<MonthStats>(`${API_URL}/stats`, {
    params: { month, year },
    signal,
  });
  return data;
};
