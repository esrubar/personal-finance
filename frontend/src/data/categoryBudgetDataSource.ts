import axios from '../api/axios.ts';
import type { CategoryBudget } from '../models/categoryBudget.ts';

const API_URL = '/api/category-budgets';

export const createCategoryBudget = async (
  categoryBudget: CategoryBudget
): Promise<CategoryBudget> => {
  const { data } = await axios.post<CategoryBudget>(API_URL, categoryBudget);
  return data;
};

export const getAllCategoryBudgets = async (): Promise<CategoryBudget[]> => {
  const { data } = await axios.get<CategoryBudget[]>(API_URL);
  return data;
};

export const updateCategoryBudget = async (
  id: string,
  categoryBudget: Partial<CategoryBudget>
): Promise<CategoryBudget> => {
  const { data } = await axios.put<CategoryBudget>(`${API_URL}/${id}`, categoryBudget);
  return data;
};

export const deleteCategoryBudget = async (id: string): Promise<void> => {
  await axios.delete(`${API_URL}/${id}`);
};
