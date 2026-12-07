import { useCallback } from 'react';
import * as monthlyPlanDataSource from '../data/monthlyPlanDataSource';
import type { MonthPlanLine } from '../models/monthlyPlan';
import { useMutation } from './useMutation';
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
  } = useQuery<MonthPlanLine[]>(fetchPlanning, { initialData: [], refreshKey });
  return { previousPlanning, loading, error };
}

/** Plan guardado del mes (lista vacía si no tiene). */
export function useMonthPlan(month: number, year: number, refreshKey?: number) {
  const fetchPlan = useCallback(
    (signal: AbortSignal) => monthlyPlanDataSource.getMonthPlan(year, month, signal),
    [month, year]
  );
  const {
    data: monthPlan,
    loading,
    error,
  } = useQuery<MonthPlanLine[]>(fetchPlan, { initialData: [], refreshKey });
  return { monthPlan, loading, error };
}

/** Guarda el plan de un mes en una sola petición: `saveMonthPlan(year, month, plan)`. */
export function useSaveMonthPlan() {
  const {
    mutate: saveMonthPlan,
    loading,
    error,
  } = useMutation(monthlyPlanDataSource.saveMonthPlan);
  return { saveMonthPlan, loading, error };
}
