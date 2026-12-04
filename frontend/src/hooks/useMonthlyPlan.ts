import { useCallback } from 'react';
import * as monthlyPlanDataSource from '../data/monthlyPlanDataSource';
import type { LastMonthlyPlanning } from '../models/monthlyPlan';
import { useQuery } from './useQuery';

export function usePreviousPlanning(month: number, year: number, refreshKey?: number) {
  const fetchPlanning = useCallback(
    () => monthlyPlanDataSource.getPreviousPlanning(year, month),
    [month, year]
  );
  const {
    data: previousPlanning,
    loading,
    error,
  } = useQuery<LastMonthlyPlanning[]>(fetchPlanning, { initialData: [], refreshKey });
  return { previousPlanning, loading, error };
}
