import axios from '../api/axios';
import { getExpensesByDescription } from './expenseDataSource';

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }));

describe('getExpensesByDescription', () => {
  it('manda el texto de búsqueda en la query, sin tocarlo', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: [] });

    await getExpensesByDescription('a/b?c#d .*');

    expect(axios.get).toHaveBeenCalledWith('/api/expenses/by-description', {
      params: { description: 'a/b?c#d .*' },
    });
  });
});
