import * as tagDataSource from '../data/tagDataSource';
import { useMutation } from './useMutation';

export function useCreateTag() {
  const { mutate: createTag, loading, error } = useMutation(tagDataSource.createTag);
  return { createTag, loading, error };
}

export function useUpdateTag() {
  const { mutate: updateTag, loading, error } = useMutation(tagDataSource.updateTag);
  return { updateTag, loading, error };
}

export function useDeleteTag() {
  const { mutate: deleteTag, loading, error } = useMutation(tagDataSource.deleteTag);
  return { deleteTag, loading, error };
}

export function useConvertCategoryToTag() {
  const {
    mutate: convertCategory,
    loading,
    error,
  } = useMutation(tagDataSource.convertCategoryToTag);
  return { convertCategory, loading, error };
}
