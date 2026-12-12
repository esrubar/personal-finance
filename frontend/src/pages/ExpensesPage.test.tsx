import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { message } from 'antd';
import { ExpensesPage } from './ExpensesPage';
import { useExpenses } from '../hooks/useExpenses';
import { useCategories } from '../hooks/useCategories.ts';
import { useDeleteExpense } from '../hooks/useExpenseMutations';
import { answerConfirm, clickDelete } from '../test/confirmDelete';

vi.mock('../hooks/useExpenses');
vi.mock('../hooks/useCategories.ts');
vi.mock('../hooks/useExpenseMutations');
// El formulario no se usa en estos tests y trae sus propias dependencias
vi.mock('../components/forms/ExpenseForm.tsx', () => ({ ExpenseForm: () => null }));

const mockedUseExpenses = vi.mocked(useExpenses);

const response = {
  data: [
    {
      _id: 'e1',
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

    expect(screen.getByText('Total Month (Febrero)')).toBeInTheDocument();
    expect(screen.getByText('Mercadona')).toBeInTheDocument();
    // Statistic separa enteros y decimales: se comprueba el entero de cada tarjeta
    expect(screen.getByText('300')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
  });

  it('cambiar el filtro de proyecto actualiza la URL y vuelve a la página 1', () => {
    renderPage('/expenses?page=3');

    fireEvent.click(screen.getByText('Only projects'));

    expect(screen.getByTestId('location')).toHaveTextContent('?project=only');
  });

  it('el filtro de categorías solo ofrece categorías de gasto y las que no tienen tipo', () => {
    renderPage();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Categories' }));

    // Las opciones visibles del desplegable (el listbox accesible de antd solo expone ids)
    const options = [...document.querySelectorAll('.ant-select-item-option-content')].map(
      (o) => o.textContent
    );
    expect(options).toEqual(['Comida', 'Ocio', 'Viajes']);
  });

  it('limpiar filtros deja la URL sin filtros', () => {
    renderPage('/expenses?project=exclude&q=x');

    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));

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
      expect(await screen.findByText('Delete expense?')).toBeInTheDocument();
      await answerConfirm('No');

      expect(deleteExpense).not.toHaveBeenCalled();
    });

    it('borra al confirmar y vuelve a pedir la lista', async () => {
      const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
      renderPage();

      clickDelete('Mercadona');
      await answerConfirm('Yes');

      await waitFor(() => expect(mockedUseExpenses).toHaveBeenLastCalledWith(expect.anything(), 1));
      expect(deleteExpense).toHaveBeenCalledWith('e1');
      expect(success).toHaveBeenCalled();
    });

    it('si falla muestra el error y no vuelve a pedir la lista', async () => {
      const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
      deleteExpense.mockRejectedValue(new Error('Sin permisos'));
      renderPage();

      clickDelete('Mercadona');
      await answerConfirm('Yes');

      await waitFor(() => expect(error).toHaveBeenCalledWith('Sin permisos'));
      expect(mockedUseExpenses).toHaveBeenLastCalledWith(expect.anything(), 0);
    });
  });
});
