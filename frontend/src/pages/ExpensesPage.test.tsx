import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { message } from 'antd';
import { ExpensesPage } from './ExpensesPage';
import { useExpenses } from '../hooks/useExpenses';
import { useCategories } from '../hooks/useCategories.ts';
import { useDeleteExpense } from '../hooks/useExpenseMutations';
import { answerConfirm, clickDelete } from '../test/confirmDelete';
import { useTags } from '../hooks/useTags';
import { mockMobileViewport } from '../test/mobileViewport';

vi.mock('../hooks/useTags');
vi.mock('../hooks/useExpenses');
vi.mock('../hooks/useCategories.ts');
vi.mock('../hooks/useExpenseMutations');
// El formulario se prueba aparte; aquí basta con poder simular que se ha guardado
vi.mock('../components/forms/ExpenseForm.tsx', () => ({
  ExpenseForm: ({ onSuccess }: { onSuccess: () => void }) => (
    <button onClick={onSuccess}>Guardar</button>
  ),
}));

const mockedUseExpenses = vi.mocked(useExpenses);

const response = {
  data: [
    {
      _id: 'e1',
      tags: [{ _id: 't1', name: 'Oporto', color: 'blue' as const }],
      amount: 50,
      realAmount: 50,
      description: 'Mercadona',
      category: { _id: 'c1', name: 'Comida' },
      transactionDate: '2026-02-10T00:00:00.000Z',
      incomes: [],
    },
  ],
  meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
  summary: { periodTotal: 300, filteredTotal: 50, projectTotal: 120 },
  range: { from: '2026-02-01', to: '2026-02-28' },
};

const LocationProbe = () => <div data-testid="location">{useLocation().search}</div>;

const renderPage = (url = '/expenses') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ExpensesPage />
      <LocationProbe />
    </MemoryRouter>
  );

describe('ExpensesPage', () => {
  beforeEach(() => {
    vi.mocked(useTags).mockReturnValue({
      tags: [{ _id: 't1', name: 'Oporto', color: 'blue', isEnabled: true }],
      loading: false,
      error: null,
    });
    mockedUseExpenses.mockReset();
    mockedUseExpenses.mockReturnValue({ expenses: response, loading: false, error: null });
    vi.mocked(useCategories).mockReturnValue({
      categories: [
        { _id: 'c1', name: 'Comida', type: 'expense', isEnabled: true },
        { _id: 'c2', name: 'Ocio', type: 'expense', isEnabled: true },
        { _id: 'c3', name: 'Nómina', type: 'income', isEnabled: true },
        { _id: 'c4', name: 'Viajes', isEnabled: true },
      ],
      loading: false,
      error: null,
    } as unknown as ReturnType<typeof useCategories>);
    vi.mocked(useDeleteExpense).mockReturnValue({
      deleteExpense: vi.fn(),
      loading: false,
    } as unknown as ReturnType<typeof useDeleteExpense>);
  });

  it('muestra los tags de cada movimiento con un enlace a su resumen', () => {
    renderPage();

    expect(screen.getByText('Oporto').closest('a')).toHaveAttribute('href', '/tags/t1');
  });

  it('al guardar vuelve a pedir los tags, porque se pueden crear en el formulario', async () => {
    renderPage();

    fireEvent.click(screen.getByText('Añadir gasto'));
    fireEvent.click(await screen.findByText('Guardar'));

    await waitFor(() => expect(useTags).toHaveBeenLastCalledWith(1));
  });

  it('filtra por los tags de la URL', () => {
    renderPage('/expenses?tag=t1&tag=t2');

    expect(mockedUseExpenses).toHaveBeenLastCalledWith(
      { page: 1, limit: 10, tag: ['t1', 't2'] },
      0
    );
  });

  it('pide los gastos con los filtros de la URL', () => {
    renderPage('/expenses?month=2026-02&category=c1&q=merca&project=only&page=2&limit=20');

    expect(mockedUseExpenses).toHaveBeenLastCalledWith(
      {
        page: 2,
        limit: 20,
        from: '2026-02-01',
        to: '2026-02-28',
        category: ['c1'],
        q: 'merca',
        project: 'only',
      },
      0
    );
  });

  it('muestra los totales del resumen y las filas', () => {
    renderPage();

    expect(screen.getByText('Total del mes (Febrero)')).toBeInTheDocument();
    expect(screen.getByText('Mercadona')).toBeInTheDocument();
    expect(screen.getByText('10/02/2026')).toBeInTheDocument();
    expect(screen.getByText('300,00 €')).toBeInTheDocument();
    expect(screen.getByText('120,00 €')).toBeInTheDocument();
  });

  it('cambiar el filtro de proyecto actualiza la URL y vuelve a la página 1', () => {
    renderPage('/expenses?page=3');

    fireEvent.click(screen.getByText('Solo proyectos'));

    expect(screen.getByTestId('location')).toHaveTextContent('?project=only');
  });

  it('el filtro de categorías solo ofrece categorías de gasto y las que no tienen tipo', () => {
    renderPage();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Categorías' }));

    // Las opciones visibles del desplegable (el listbox accesible de antd solo expone ids)
    const options = [...document.querySelectorAll('.ant-select-item-option-content')].map(
      (o) => o.textContent
    );
    expect(options).toEqual(['Comida', 'Ocio', 'Viajes']);
  });

  it('limpiar filtros deja la URL sin filtros', () => {
    renderPage('/expenses?project=exclude&q=x');

    fireEvent.click(screen.getByRole('button', { name: /limpiar filtros/i }));

    expect(screen.getByTestId('location')).toBeEmptyDOMElement();
  });

  describe('borrado', () => {
    const deleteExpense = vi.fn();

    beforeEach(() => {
      deleteExpense.mockReset().mockResolvedValue(undefined);
      vi.mocked(useDeleteExpense).mockReturnValue({ deleteExpense, loading: false, error: null });
    });

    it('no borra si no se confirma', async () => {
      renderPage();

      clickDelete('Mercadona');
      expect(await screen.findByText('¿Borrar el gasto?')).toBeInTheDocument();
      await answerConfirm('No');

      expect(deleteExpense).not.toHaveBeenCalled();
    });

    it('borra al confirmar y vuelve a pedir la lista', async () => {
      const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
      renderPage();

      clickDelete('Mercadona');
      await answerConfirm('Sí');

      await waitFor(() => expect(mockedUseExpenses).toHaveBeenLastCalledWith(expect.anything(), 1));
      expect(deleteExpense).toHaveBeenCalledWith('e1');
      expect(success).toHaveBeenCalled();
    });

    it('si falla muestra el error y no vuelve a pedir la lista', async () => {
      const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
      deleteExpense.mockRejectedValue(new Error('Sin permisos'));
      renderPage();

      clickDelete('Mercadona');
      await answerConfirm('Sí');

      await waitFor(() => expect(error).toHaveBeenCalledWith('Sin permisos'));
      expect(mockedUseExpenses).toHaveBeenLastCalledWith(expect.anything(), 0);
    });
  });

  it('en el móvil muestra los ingresos vinculados dentro de la ficha del gasto', () => {
    const restore = mockMobileViewport();
    const [expense] = response.data;
    mockedUseExpenses.mockReturnValue({
      expenses: {
        ...response,
        data: [
          {
            ...expense,
            realAmount: 38,
            incomes: [{ _id: 'i1', amount: 12, description: 'Bizum de Ana' }],
          },
        ],
      },
      loading: false,
      error: null,
    } as unknown as ReturnType<typeof useExpenses>);

    renderPage();

    expect(screen.queryByRole('columnheader')).not.toBeInTheDocument();
    expect(screen.getByText('Mercadona')).toBeInTheDocument();
    expect(screen.getByText('Ingresos vinculados')).toBeInTheDocument();
    expect(screen.getByText('Bizum de Ana')).toBeInTheDocument();
    restore();
  });
});
