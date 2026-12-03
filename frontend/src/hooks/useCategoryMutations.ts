import * as categoryDataSource from '../data/categoryDataSource';
import { useMutation } from './useMutation';

export function useCreateCategory() {
  const { mutate: createCategory, loading, error } = useMutation(categoryDataSource.createCategory);
  return { createCategory, loading, error };
}

export function useUpdateCategory() {
  const { mutate: updateCategory, loading, error } = useMutation(categoryDataSource.updateCategory);
  return { updateCategory, loading, error };
}

export function useDeleteCategory() {
  const { mutate: deleteCategory, loading, error } = useMutation(categoryDataSource.deleteCategory);
  return { deleteCategory, loading, error };
}
