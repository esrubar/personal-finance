import { describe, expect, it } from 'vitest';
import { FilteredExpenseQuery } from './filteredExpensequeryDTO';

describe('FilteredExpenseQuery', () => {
  it('aplica page=1 y limit=10 por defecto', () => {
    const query = new FilteredExpenseQuery();

    expect(query).toMatchObject({ page: 1, limit: 10, year: undefined, month: undefined });
  });

  it('convierte a número los valores de la query string', () => {
    const query = new FilteredExpenseQuery({
      page: '3',
      limit: '25',
      year: '2024',
      month: '5',
    } as any);

    expect(query).toMatchObject({ page: 3, limit: 25, year: 2024, month: 5 });
  });

  it('corrige valores inválidos o negativos', () => {
    const query = new FilteredExpenseQuery({ page: -2, limit: 0, year: 'abc' } as any);

    expect(query).toMatchObject({ page: 1, limit: 10, year: undefined });
  });
});
