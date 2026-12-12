import axios from '../api/axios';
import { getMonthTotals, getStats } from './overviewDataSource';
import {
  getMonthPlan,
  getPlanHistory,
  getPreviousPlanning,
  saveMonthPlan,
} from './monthlyPlanDataSource';

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn() } }));

const params = { month: 5, year: 2026 };

describe('rutas con mes y año en la query', () => {
  beforeEach(() => {
    vi.mocked(axios.get).mockResolvedValue({ data: [] });
    vi.mocked(axios.put).mockResolvedValue({ data: [] });
  });

  it('getStats pide /api/overview', async () => {
    await getStats(2026, 5);

    expect(axios.get).toHaveBeenCalledWith('/api/overview', { params });
  });

  it('getMonthTotals pide /api/overview/stats', async () => {
    const signal = new AbortController().signal;

    await getMonthTotals(2026, 5, signal);

    expect(axios.get).toHaveBeenCalledWith('/api/overview/stats', { params, signal });
  });

  it('getMonthPlan pide /api/monthly-plan', async () => {
    const signal = new AbortController().signal;

    await getMonthPlan(2026, 5, signal);

    expect(axios.get).toHaveBeenCalledWith('/api/monthly-plan', { params, signal });
  });

  it('getPreviousPlanning pide /api/monthly-plan/previous', async () => {
    await getPreviousPlanning(2026, 5);

    expect(axios.get).toHaveBeenCalledWith('/api/monthly-plan/previous', { params });
  });

  it('getPlanHistory pide /api/monthly-plan/history', async () => {
    const signal = new AbortController().signal;

    await getPlanHistory(2026, 5, signal);

    expect(axios.get).toHaveBeenCalledWith('/api/monthly-plan/history', { params, signal });
  });

  it('saveMonthPlan guarda en /api/monthly-plan', async () => {
    const plan = { budgets: [], savings: [] };

    await saveMonthPlan(2026, 5, plan);

    expect(axios.put).toHaveBeenCalledWith('/api/monthly-plan', plan, { params });
  });
});
