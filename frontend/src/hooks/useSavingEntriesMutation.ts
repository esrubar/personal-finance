import * as savingEntryDataSource from '../data/savingEntriesDataSource.ts';
import { useMutation } from './useMutation';

export function useCreateSavingEntry() {
  const {
    mutate: createSavingEntry,
    loading,
    error,
  } = useMutation(savingEntryDataSource.createSavingEntry);
  return { createSavingEntry, loading, error };
}
