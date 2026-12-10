import { act, renderHook } from '@testing-library/react';
import * as overviewDataSource from '../data/overviewDataSource';
import type { OverviewData } from '../models/overview';
import { deferred } from '../test/deferred';
import { useMensualStats } from './useOverview';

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
