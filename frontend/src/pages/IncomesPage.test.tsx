import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { message } from 'antd';
import { IncomesPage } from './IncomesPage';
import { useIncomes } from '../hooks/useIncomes';
import { useCategories } from '../hooks/useCategories.ts';
import { useDeleteIncome } from '../hooks/useIncomeMutations';
import { answerConfirm, clickDelete } from '../test/confirmDelete';

vi.mock('../hooks/useIncomes');
vi.mock('../hooks/useCategories.ts');
vi.mock('../hooks/useIncomeMutations');
// El formulario no se usa en estos tests y trae sus propias dependencias
vi.mock('../components/forms/IncomeForm.tsx', () => ({ IncomeForm: () => null }));

const mockedUseIncomes = vi.mocked(useIncomes);

const response = {
  data: [
    {
      _id: 'i1',
      amount: 15,
      description: 'Bizum cena',
      category: { _id: 'c1', name: 'Reembolsos' },
      transactionDate: '2026-02-10T00:00:00.000Z',
    },
  ],
  meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
  summary: { periodTotal: 2015, filteredTotal: 15 },
  range: { from: '2026-02-01', to: '2026-02-28' },
};

const LocationProbe = () => <div data-testid="location">{useLocation().search}</div>;

const renderPage = (url = '/incomes') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <IncomesPage />
      <LocationProbe />
    </MemoryRouter>
  );

describe('IncomesPage', () => {
  beforeEach(() => {
    mockedUseIncomes.mockReset();
    mockedUseIncomes.mockReturnValue({ incomes: response, loading: false, error: null });
    vi.mocked(useCategories).mockReturnValue({
      categories: [
        { _id: 'c1', name: 'Reembolsos', type: 'income', isEnabled: true },
        { _id: 'c2', name: 'Comida', type: 'expense', isEnabled: true },
        { _id: 'c3', name: 'Viajes', isEnabled: true },
      ],
      loading: false,
      error: null,
    } as unknown as ReturnType<typeof useCategories>);
    vi.mocked(useDeleteIncome).mockReturnValue({
      deleteIncome: vi.fn(),
      loading: false,
    } as unknown as ReturnType<typeof useDeleteIncome>);
  });

  it('pide los ingresos con los filtros de la URL', () => {
    renderPage('/incomes?month=2026-02&category=c1&q=bizum&linked=only&limit=20');

    expect(mockedUseIncomes).toHaveBeenLastCalledWith(
      {
        page: 1,
        limit: 20,
        from: '2026-02-01',
        to: '2026-02-28',
        category: ['c1'],
        q: 'bizum',
        linked: 'only',
      },
      0
    );
  });

  it('muestra las filas y los totales', () => {
    renderPage();

    expect(screen.getByText('Bizum cena')).toBeInTheDocument();
    expect(screen.getByText('10/02/2026')).toBeInTheDocument();
    expect(screen.getByText('Total del mes (Febrero)')).toBeInTheDocument();
    expect(screen.getByText('2.015,00 €')).toBeInTheDocument();
  });

  it('el filtro de categorías solo ofrece categorías de ingreso y las que no tienen tipo', () => {
    renderPage();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Categorías' }));

    // Las opciones visibles del desplegable (el listbox accesible de antd solo expone ids)
    const options = [...document.querySelectorAll('.ant-select-item-option-content')].map(
      (o) => o.textContent
    );
    expect(options).toEqual(['Reembolsos', 'Viajes']);
  });

  it('cambiar la vinculación actualiza la URL', () => {
    renderPage('/incomes?page=2');

    fireEvent.click(screen.getByText('Sin vincular'));

    expect(screen.getByTestId('location')).toHaveTextContent('?linked=exclude');
  });

  describe('borrado', () => {
    const deleteIncome = vi.fn();

    beforeEach(() => {
      deleteIncome.mockReset().mockResolvedValue(undefined);
      vi.mocked(useDeleteIncome).mockReturnValue({ deleteIncome, loading: false, error: null });
    });

    it('no borra si no se confirma', async () => {
      renderPage();

      clickDelete('Bizum cena');
      expect(await screen.findByText('¿Borrar el ingreso?')).toBeInTheDocument();
      await answerConfirm('No');

      expect(deleteIncome).not.toHaveBeenCalled();
    });

    it('borra al confirmar y vuelve a pedir la lista', async () => {
      const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
      renderPage();

      clickDelete('Bizum cena');
      await answerConfirm('Sí');

      await waitFor(() => expect(mockedUseIncomes).toHaveBeenLastCalledWith(expect.anything(), 1));
      expect(deleteIncome).toHaveBeenCalledWith('i1');
      expect(success).toHaveBeenCalled();
    });

    it('si falla muestra el error y no vuelve a pedir la lista', async () => {
      const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
      deleteIncome.mockRejectedValue(new Error('Sin permisos'));
      renderPage();

      clickDelete('Bizum cena');
      await answerConfirm('Sí');

      await waitFor(() => expect(error).toHaveBeenCalledWith('Sin permisos'));
      expect(mockedUseIncomes).toHaveBeenLastCalledWith(expect.anything(), 0);
    });
  });
});
