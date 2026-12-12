import { useCallback } from 'react';
import * as monthlyPlanDataSource from '../data/monthlyPlanDataSource';
import type { MonthPlanLine, PlanHistory } from '../models/monthlyPlan';
import { useMutation } from './useMutation';
import { useQuery } from './useQuery';

/**
 * Plan del mes anterior, pedido solo cuando se llama a
 * `fetchPreviousPlanning(year, month)` (al elegir una opción de "Copiar el mes anterior"), no al montar.
 */
export function useFetchPreviousPlanning() {
  const {
    mutate: fetchPreviousPlanning,
    loading,
    error,
  } = useMutation(monthlyPlanDataSource.getPreviousPlanning);
  return { fetchPreviousPlanning, loading, error };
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

const NO_HISTORY: PlanHistory = { months: [], categories: [], projects: [] };

/** Histórico de gasto por categoría para ajustar el plan; vacío mientras carga o si falla. */
export function usePlanHistory(month: number, year: number, refreshKey?: number) {
  const fetchHistory = useCallback(
    (signal: AbortSignal) => monthlyPlanDataSource.getPlanHistory(year, month, signal),
    [month, year]
  );
  const { data, loading, error } = useQuery<PlanHistory>(fetchHistory, {
    initialData: NO_HISTORY,
    refreshKey,
  });
  // `useQuery` conserva los datos anteriores: al cambiar de mes serían los de otro periodo
  return { planHistory: loading || error ? NO_HISTORY : data, loading, error };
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
