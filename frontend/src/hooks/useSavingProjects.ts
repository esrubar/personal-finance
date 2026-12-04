import { useCallback } from 'react';
import * as savingProjectDataSource from '../data/savingProjectDataSource';
import type { SavingProject, SavingProjectWithEntries } from '../models/savingProject';
import { useQuery } from './useQuery';

export function useSavingProjects(refreshKey?: number) {
  const {
    data: savingProjects,
    loading,
    error,
  } = useQuery<SavingProject[]>(savingProjectDataSource.getSavingProjects, {
    initialData: [],
    refreshKey,
  });
  return { savingProjects, loading, error };
}

export function useSavingProjectDetails(id: string) {
  const fetchDetails = useCallback(() => savingProjectDataSource.getSavingProjectDetails(id), [id]);
  const {
    data: savingProject,
    loading,
    error,
  } = useQuery<SavingProjectWithEntries | null>(fetchDetails, {
    initialData: null,
    enabled: !!id,
  });
  return { savingProject, loading, error };
}
