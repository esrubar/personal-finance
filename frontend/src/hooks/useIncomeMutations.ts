import * as incomeDataSource from '../data/incomeDataSource';
import { useMutation } from './useMutation';

export function useCreateIncome() {
  const { mutate: createIncome, loading, error } = useMutation(incomeDataSource.createIncome);
  return { createIncome, loading, error };
}

export function useCreateIncomes() {
  const { mutate: createIncomes, loading, error } = useMutation(incomeDataSource.createIncomes);
  return { createIncomes, loading, error };
}

export function useUpdateIncome() {
  const { mutate: updateIncome, loading, error } = useMutation(incomeDataSource.updateIncome);
  return { updateIncome, loading, error };
}

export function useDeleteIncome() {
  const { mutate: deleteIncome, loading, error } = useMutation(incomeDataSource.deleteIncome);
  return { deleteIncome, loading, error };
}
