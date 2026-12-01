import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { enumField, monthField, multiField, textField, useUrlFilters } from './useUrlFilters';

const schema = {
  month: monthField(),
  category: multiField(),
  q: textField(),
  project: enumField(['all', 'only', 'exclude'] as const, 'all'),
};

/** Renderiza el hook dentro de un router con la URL inicial y expone también `location`. */
const renderFilters = (initialUrl = '/expenses') => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[initialUrl]}>{children}</MemoryRouter>
  );
  return renderHook(() => ({ ...useUrlFilters(schema), location: useLocation() }), { wrapper });
};

const search = (result: { current: { location: { search: string } } }) =>
  decodeURIComponent(result.current.location.search);

describe('useUrlFilters', () => {
  describe('lectura de la URL', () => {
    it('sin parámetros: valores por defecto y página 1', () => {
      const { result } = renderFilters();

      expect(result.current.filters).toEqual({
        month: undefined,
        category: [],
        q: '',
        project: 'all',
      });
      expect(result.current).toMatchObject({ page: 1, limit: 10, hasActiveFilters: false });
      expect(result.current.apiParams).toEqual({ page: 1, limit: 10 });
    });

    it('lee filtros, página y límite, y los traduce a parámetros de la API', () => {
      const { result } = renderFilters(
        '/expenses?month=2026-02&category=a&category=b&q=merca&project=only&page=3&limit=20'
      );

      expect(result.current.filters).toEqual({
        month: '2026-02',
        category: ['a', 'b'],
        q: 'merca',
        project: 'only',
      });
      expect(result.current.hasActiveFilters).toBe(true);
      expect(result.current.apiParams).toEqual({
        page: 3,
        limit: 20,
        from: '2026-02-01',
        to: '2026-02-28',
        category: ['a', 'b'],
        q: 'merca',
        project: 'only',
      });
    });

    it('ignora valores no válidos y usa los valores por defecto', () => {
      const { result } = renderFilters('/expenses?month=2026-13&project=todos&page=-1&limit=abc');

      expect(result.current.filters).toMatchObject({ month: undefined, project: 'all' });
      expect(result.current.apiParams).toEqual({ page: 1, limit: 10 });
    });

    it('limita limit a 100', () => {
      const { result } = renderFilters('/expenses?limit=500');

      expect(result.current.limit).toBe(100);
    });

    it('mantiene la referencia de apiParams entre renders si la URL no cambia', () => {
      const { result, rerender } = renderFilters('/expenses?q=x');
      const first = result.current.apiParams;

      rerender();

      expect(result.current.apiParams).toBe(first);
    });
  });

  describe('escritura en la URL', () => {
    it('setFilter escribe el filtro y vuelve a la página 1', () => {
      const { result } = renderFilters('/expenses?page=4');

      act(() => result.current.setFilter('category', ['a', 'b']));

      expect(search(result)).toBe('?category=a&category=b');
      expect(result.current.page).toBe(1);
    });

    it('no escribe los valores por defecto', () => {
      const { result } = renderFilters('/expenses?project=only&q=x');

      act(() => result.current.setFilters({ project: 'all', q: '  ' }));

      expect(search(result)).toBe('');
    });

    it('conserva los parámetros que no pertenecen al esquema', () => {
      const { result } = renderFilters('/expenses?otro=1');

      act(() => result.current.setFilter('month', '2026-03'));

      expect(search(result)).toBe('?otro=1&month=2026-03');
    });

    it('setPagination cambia de página y omite page=1 y el límite por defecto', () => {
      const { result } = renderFilters('/expenses?q=x');

      act(() => result.current.setPagination(2, 10));
      expect(search(result)).toBe('?q=x&page=2');

      act(() => result.current.setPagination(1, 10));
      expect(search(result)).toBe('?q=x');
    });

    it('setPagination vuelve a la página 1 si cambia el tamaño de página', () => {
      const { result } = renderFilters('/expenses?page=3');

      act(() => result.current.setPagination(3, 50));

      expect(search(result)).toBe('?limit=50');
      expect(result.current).toMatchObject({ page: 1, limit: 50 });
    });

    it('clear quita filtros y página pero mantiene el tamaño de página', () => {
      const { result } = renderFilters(
        '/expenses?month=2026-02&category=a&q=x&project=only&page=2&limit=20'
      );

      act(() => result.current.clear());

      expect(search(result)).toBe('?limit=20');
      expect(result.current.hasActiveFilters).toBe(false);
    });
  });
});
