import * as savingProjectDataSource from '../data/savingProjectDataSource';
import { useMutation } from './useMutation';

export function useCreateSavingProject() {
  const {
    mutate: createSavingProject,
    loading,
    error,
  } = useMutation(savingProjectDataSource.createSavingProject);
  return { createSavingProject, loading, error };
}

export function useUpdateSavingProject() {
  const {
    mutate: updateSavingProject,
    loading,
    error,
  } = useMutation(savingProjectDataSource.updateSavingProject);
  return { updateSavingProject, loading, error };
}

export function useDeleteSavingProject() {
  const {
    mutate: deleteSavingProject,
    loading,
    error,
  } = useMutation(savingProjectDataSource.deleteSavingProject);
  return { deleteSavingProject, loading, error };
}
