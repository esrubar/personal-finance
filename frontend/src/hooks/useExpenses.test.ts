import { renderHook, waitFor } from '@testing-library/react';
import { useExpenses, useExpensesByDescription } from './useExpenses';
import * as expenseDataSource from '../data/expenseDataSource';
import type { FilteredExpenseParams } from '../models/filteredExpenseParams';

vi.mock('../data/expenseDataSource');

const getExpenses = vi.mocked(expenseDataSource.getExpenses);

// Referencia estable: el hook depende de `params` en su useEffect
const params = { page: 1, limit: 10 } as FilteredExpenseParams;

const page = (amount: number) =>
  ({ data: [{ _id: '1', amount }], page: 1, total: 1 }) as unknown as Awaited<
    ReturnType<typeof expenseDataSource.getExpenses>
  >;

describe('useExpenses', () => {
  beforeEach(() => {
    getExpenses.mockReset();
  });

  it('empieza cargando y luego devuelve los datos', async () => {
    getExpenses.mockResolvedValue(page(10));

    const { result } = renderHook(() => useExpenses(params));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.expenses).toEqual(page(10));
    expect(result.current.error).toBeNull();
    expect(getExpenses).toHaveBeenCalledWith(params, expect.any(AbortSignal));
  });

  it('expone el error si falla la petición', async () => {
    getExpenses.mockRejectedValue(new Error('Network Error'));

    const { result } = renderHook(() => useExpenses(params));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error?.message).toBe('Network Error');
    expect(result.current.expenses).toBeUndefined();
  });

  it('vuelve a pedir los datos al cambiar refreshKey', async () => {
    getExpenses.mockResolvedValueOnce(page(10)).mockResolvedValueOnce(page(20));

    const { result, rerender } = renderHook(({ key }) => useExpenses(params, key), {
      initialProps: { key: 0 },
    });
    await waitFor(() => expect(result.current.expenses).toEqual(page(10)));

    rerender({ key: 1 });

    await waitFor(() => expect(result.current.expenses).toEqual(page(20)));
    expect(getExpenses).toHaveBeenCalledTimes(2);
  });
});

describe('useExpensesByDescription', () => {
  const search = vi.mocked(expenseDataSource.getExpensesByDescription);

  it('no pide nada con el texto vacío y busca al escribir', async () => {
    search.mockResolvedValue([]);

    const { result, rerender } = renderHook(({ text }) => useExpensesByDescription(text), {
      initialProps: { text: '' },
    });
    expect(search).not.toHaveBeenCalled();
    expect(result.current).toEqual({ expenses: null, loading: false, error: null });

    rerender({ text: 'luz' });

    await waitFor(() => expect(result.current.expenses).toEqual([]));
    expect(search).toHaveBeenCalledWith('luz');
  });
});
