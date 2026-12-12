import { act, renderHook } from '@testing-library/react';
import * as monthlyPlanDataSource from '../data/monthlyPlanDataSource';
import type { MonthPlanLine, PlanHistory } from '../models/monthlyPlan';
import { deferred } from '../test/deferred';
import {
  useFetchPreviousPlanning,
  useMonthPlan,
  usePlanHistory,
  useSaveMonthPlan,
} from './useMonthlyPlan';

vi.mock('../data/monthlyPlanDataSource');

describe('useMonthPlan', () => {
  it('pide el plan del mes y, al cambiar de mes, la respuesta lenta no pisa a la nueva', async () => {
    const november = deferred<MonthPlanLine[]>();
    const december = deferred<MonthPlanLine[]>();
    const getMonthPlan = vi
      .mocked(monthlyPlanDataSource.getMonthPlan)
      .mockReturnValueOnce(november.promise)
      .mockReturnValueOnce(december.promise);

    const { result, rerender } = renderHook(({ month }) => useMonthPlan(month, 2026), {
      initialProps: { month: 11 },
    });
    expect(result.current).toMatchObject({ monthPlan: [], loading: true });

    rerender({ month: 12 });
    await act(async () => december.resolve([{ projectId: 'p1', amount: 100 }]));
    await act(async () => november.resolve([{ projectId: 'p1', amount: 50 }]));

    expect(getMonthPlan.mock.calls.map(([year, month]) => [year, month])).toEqual([
      [2026, 11],
      [2026, 12],
    ]);
    expect(result.current).toMatchObject({
      monthPlan: [{ projectId: 'p1', amount: 100 }],
      loading: false,
    });
  });
});

describe('usePlanHistory', () => {
  it('al cambiar de mes no deja a la vista el histórico del anterior, ni si falla', async () => {
    const december: PlanHistory = {
      months: [{ month: 11, year: 2026 }],
      categories: [{ categoryId: 'c1', average: 58, months: [{ planned: 30, spent: 58 }] }],
      projects: [],
    };
    const january = deferred<PlanHistory>();
    vi.mocked(monthlyPlanDataSource.getPlanHistory)
      .mockResolvedValueOnce(december)
      .mockReturnValueOnce(january.promise);
    const empty = { months: [], categories: [], projects: [] };

    const { result, rerender } = renderHook(({ month }) => usePlanHistory(month, 2026), {
      initialProps: { month: 12 },
    });
    await act(async () => {});
    expect(result.current).toEqual({ planHistory: december, loading: false, error: null });

    rerender({ month: 1 });
    expect(result.current).toMatchObject({ planHistory: empty, loading: true });

    await act(async () => january.reject(new Error('Network Error')));
    expect(result.current).toMatchObject({ planHistory: empty, loading: false });
    expect(result.current.error?.message).toBe('Network Error');
  });
});

describe('useSaveMonthPlan', () => {
  const plan = { budgets: [{ categoryId: 'c1', amount: 300 }], savings: [] };

  it('envía el plan en una sola petición y devuelve el plan guardado', async () => {
    const saved = [{ _id: 'b1', categoryId: 'c1', amount: 300 }];
    const saveMonthPlan = vi.mocked(monthlyPlanDataSource.saveMonthPlan).mockResolvedValue(saved);
    const { result } = renderHook(() => useSaveMonthPlan());

    let response: MonthPlanLine[] = [];
    await act(async () => {
      response = await result.current.saveMonthPlan(2026, 12, plan);
    });

    expect(saveMonthPlan).toHaveBeenCalledTimes(1);
    expect(saveMonthPlan).toHaveBeenCalledWith(2026, 12, plan);
    expect(response).toEqual(saved);
  });

  it('si falla relanza el error y lo deja en el estado', async () => {
    vi.mocked(monthlyPlanDataSource.saveMonthPlan).mockRejectedValue(
      new Error('El proyecto de ahorro no existe')
    );
    const { result } = renderHook(() => useSaveMonthPlan());

    await act(async () => {
      await expect(result.current.saveMonthPlan(2026, 12, plan)).rejects.toThrow(
        'El proyecto de ahorro no existe'
      );
    });

    expect(result.current.error?.message).toBe('El proyecto de ahorro no existe');
  });
});

describe('useFetchPreviousPlanning', () => {
  it('no pide nada al montar y pide el plan del mes anterior al llamarlo', async () => {
    const previous = [{ categoryId: 'c1', amount: 300 }];
    const getPreviousPlanning = vi
      .mocked(monthlyPlanDataSource.getPreviousPlanning)
      .mockResolvedValue(previous);
    const { result } = renderHook(() => useFetchPreviousPlanning());
    expect(getPreviousPlanning).not.toHaveBeenCalled();

    let response: MonthPlanLine[] = [];
    await act(async () => {
      response = await result.current.fetchPreviousPlanning(2026, 12);
    });

    expect(getPreviousPlanning).toHaveBeenCalledWith(2026, 12);
    expect(response).toEqual(previous);
  });
});
