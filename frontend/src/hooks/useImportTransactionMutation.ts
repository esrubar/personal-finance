import * as importTransactionDataSource from '../data/importTransactionDataSource';
import { useMutation } from './useMutation';

export function useImportTransaction() {
  const {
    mutate: fetchTransactions,
    loading,
    error,
  } = useMutation(importTransactionDataSource.importTransactions);
  return { fetchTransactions, loading, error };
}
