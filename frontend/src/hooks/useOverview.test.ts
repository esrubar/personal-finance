import { act, renderHook } from '@testing-library/react';
import * as overviewDataSource from '../data/overviewDataSource';
import type { MonthStats, OverviewData } from '../models/overview';
import { deferred } from '../test/deferred';
import { useMensualStats, useMonthTotals } from './useOverview';

vi.mock('../data/overviewDataSource');

const overview = (income: number) =>
  ({
    stats: { income, expenses: 0, savings: 0, provisions: 0, spentFromSavings: 0, budget: 0 },
  }) as OverviewData;

describe('useMensualStats', () => {
  it('al cambiar de mes, la respuesta lenta del mes anterior no pisa a la del actual', async () => {
    const january = deferred<OverviewData>();
    const february = deferred<OverviewData>();
    const getStats = vi
      .mocked(overviewDataSource.getStats)
      .mockReturnValueOnce(january.promise)
      .mockReturnValueOnce(february.promise);

    const { result, rerender } = renderHook(({ month }) => useMensualStats(month, 2026), {
      initialProps: { month: 1 },
    });
    expect(result.current.overviewData.stats.income).toBe(0);

    rerender({ month: 2 });
    await act(async () => february.resolve(overview(200)));
    await act(async () => january.resolve(overview(100)));

    expect(getStats.mock.calls).toEqual([
      [2026, 1],
      [2026, 2],
    ]);
    expect(result.current.overviewData.stats.income).toBe(200);
  });
});

describe('useMonthTotals', () => {
  const totals = (income: number): MonthStats => ({
    income,
    expenses: 0,
    savings: 0,
    provisions: 0,
    expensesByCategory: [],
  });

  it('pide solo los totales del mes y la respuesta lenta del mes anterior no pisa a la actual', async () => {
    const january = deferred<MonthStats>();
    const february = deferred<MonthStats>();
    const getMonthTotals = vi
      .mocked(overviewDataSource.getMonthTotals)
      .mockReturnValueOnce(january.promise)
      .mockReturnValueOnce(february.promise);

    const { result, rerender } = renderHook(({ month }) => useMonthTotals(month, 2026), {
      initialProps: { month: 1 },
    });
    expect(result.current.monthTotals).toEqual(totals(0));

    rerender({ month: 2 });
    await act(async () => february.resolve(totals(200)));
    await act(async () => january.resolve(totals(100)));

    expect(getMonthTotals.mock.calls.map(([year, month]) => [year, month])).toEqual([
      [2026, 1],
      [2026, 2],
    ]);
    expect(overviewDataSource.getStats).not.toHaveBeenCalled();
    expect(result.current.monthTotals.income).toBe(200);
  });
});
