import axios from '../api/axios';
import { getExpensesByDescription } from './expenseDataSource';

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }));

describe('getExpensesByDescription', () => {
  it('codifica el texto de búsqueda en la URL', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: [] });

    await getExpensesByDescription('a/b?c#d .*');

    expect(axios.get).toHaveBeenCalledWith('/api/expenses/byDescription/a%2Fb%3Fc%23d%20.*');
  });
});
