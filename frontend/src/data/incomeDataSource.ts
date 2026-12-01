import axios from '../api/axios';
import type { Income, IncomeListSummary } from '../models/income';
import type { FilteredIncomeParams } from '../models/filteredIncomeParams.ts';
import type { ListResponse } from '../models/listResponse.ts';

const API_URL = '/api/incomes';

export const getIncomes = async (
  params: FilteredIncomeParams,
  signal?: AbortSignal
): Promise<ListResponse<Income, IncomeListSummary>> => {
  const { data } = await axios.get<ListResponse<Income, IncomeListSummary>>(API_URL, {
    params,
    signal,
  });
  return data;
};

export const getIncome = async (id: string): Promise<Income> => {
  const { data } = await axios.get<Income>(`${API_URL}/${id}`);
  return data;
};

export const createIncome = async (income: Income): Promise<Income> => {
  const { data } = await axios.post<Income>(API_URL, income);
  return data;
};

export const createIncomes = async (incomes: Income[]): Promise<Income[]> => {
  const { data } = await axios.post<Income[]>(`${API_URL}/create-many`, incomes);
  return data;
};

export const updateIncome = async (id: string, income: Income): Promise<Income> => {
  const { data } = await axios.put<Income>(`${API_URL}/${id}`, income);
  return data;
};

export const deleteIncome = async (id: string): Promise<void> => {
  await axios.delete(`${API_URL}/${id}`);
};
