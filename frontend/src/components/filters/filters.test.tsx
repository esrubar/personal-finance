import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { FilterBar, SearchFilter, SEARCH_DEBOUNCE_MS, SegmentedFilter, CategoryFilter } from '.';

describe('FilterBar', () => {
  it('muestra los filtros y llama a onClear', () => {
    const onClear = vi.fn();
    render(
      <FilterBar onClear={onClear} hasActiveFilters>
        <span>filtro</span>
      </FilterBar>
    );

    expect(screen.getByText('filtro')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /limpiar filtros/i }));
    expect(onClear).toHaveBeenCalled();
  });

  it('deshabilita limpiar si no hay filtros activos', () => {
    render(
      <FilterBar onClear={vi.fn()} hasActiveFilters={false}>
        <span />
      </FilterBar>
    );

    expect(screen.getByRole('button', { name: /limpiar filtros/i })).toBeDisabled();
  });
});

describe('SearchFilter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('avisa una sola vez cuando se deja de escribir', () => {
    const onChange = vi.fn();
    render(<SearchFilter value="" onChange={onChange} />);
    const input = screen.getByRole('searchbox');

    fireEvent.change(input, { target: { value: 'mer' } });
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 50));
    fireEvent.change(input, { target: { value: 'merca' } });
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 50));
    expect(onChange).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(50));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('merca');
  });

  it('se sincroniza si el valor cambia desde fuera sin volver a avisar', () => {
    const onChange = vi.fn();
    const { rerender } = render(<SearchFilter value="merca" onChange={onChange} />);

    rerender(<SearchFilter value="" onChange={onChange} />);
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));

    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('SegmentedFilter', () => {
  it('cambia de opción', () => {
    const onChange = vi.fn();
    render(
      <SegmentedFilter
        ariaLabel="Proyecto"
        options={[
          { label: 'Todos', value: 'all' },
          { label: 'Solo proyectos', value: 'only' },
        ]}
        value="all"
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByText('Solo proyectos'));

    expect(onChange).toHaveBeenCalledWith('only');
  });
});

describe('CategoryFilter', () => {
  it('muestra las categorías seleccionadas como etiquetas', () => {
    const { container } = render(
      <CategoryFilter
        categories={[
          { _id: 'c1', name: 'Comida' },
          { _id: 'c2', name: 'Ocio' },
        ]}
        value={['c2']}
        onChange={vi.fn()}
      />
    );

    const select = container.querySelector('.ant-select') as HTMLElement;
    expect(within(select).getByText('Ocio')).toBeInTheDocument();
    expect(within(select).queryByText('Comida')).not.toBeInTheDocument();
  });
});
