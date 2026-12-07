import axios from '../api/axios';
import type { Expense, ExpenseListSummary, MensualExpense } from '../models/expense';
import type { FilteredExpenseParams } from '../models/filteredExpenseParams.ts';
import type { ListResponse } from '../models/listResponse.ts';

const API_URL = '/api/expenses';

export const getExpenses = async (
  params: FilteredExpenseParams,
  signal?: AbortSignal
): Promise<ListResponse<Expense, ExpenseListSummary>> => {
  const { data } = await axios.get<ListResponse<Expense, ExpenseListSummary>>(API_URL, {
    params,
    signal,
  });
  return data;
};

export const getExpense = async (id: string): Promise<Expense> => {
  const { data } = await axios.get<Expense>(`${API_URL}/${id}`);
  return data;
};

export const createExpense = async (expense: Expense): Promise<Expense> => {
  const { data } = await axios.post<Expense>(API_URL, expense);
  return data;
};

export const createExpenses = async (expenses: Expense[]): Promise<Expense[]> => {
  const { data } = await axios.post<Expense[]>(`${API_URL}/create-many`, expenses);
  return data;
};

export const updateExpense = async (id: string, expense: Expense): Promise<Expense> => {
  const { data } = await axios.put<Expense>(`${API_URL}/${id}`, expense);
  return data;
};

export const deleteExpense = async (id: string): Promise<void> => {
  await axios.delete(`${API_URL}/${id}`);
};

export const getMensualExpenses = async (
  month: number,
  year: number
): Promise<MensualExpense[]> => {
  const { data } = await axios.get<MensualExpense[]>(
    `${API_URL}/getMensualExpenses/${month}/${year}`
  );
  return data;
};

export const getExpensesByDescription = async (description: string): Promise<Expense[]> => {
  const { data } = await axios.get<Expense[]>(
    `${API_URL}/byDescription/${encodeURIComponent(description)}`
  );
  return data;
};

export const getExpensesByCategory = async (categoryId: string): Promise<Expense[]> => {
  const { data } = await axios.get<Expense[]>(`${API_URL}/byCategory/${categoryId}`);
  return data;
};
