import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { message } from 'antd';
import { CategoryBudgetsPage } from './CategoryBudgetsPage';
import { useAllCategoryBudgets } from '../hooks/useCategoryBudgets';
import { useDeleteCategoryBudget } from '../hooks/useCategoryBudgetMutations';
import { answerConfirm, clickDelete } from '../test/confirmDelete';
import type { CategoryBudget } from '../models/categoryBudget';

vi.mock('../hooks/useCategoryBudgets');
vi.mock('../hooks/useCategoryBudgetMutations');
// Sustituto del formulario: muestra qué presupuesto recibe y permite simular que se guarda
vi.mock('../components/forms/CategoryBudgetForm', () => ({
  CategoryBudgetForm: ({
    initialData,
    onSuccess,
  }: {
    initialData?: CategoryBudget;
    onSuccess?: () => void;
  }) => (
    <div data-testid="budget-form">
      <span>{initialData?._id ?? 'nuevo'}</span>
      <button onClick={onSuccess}>Guardar</button>
    </div>
  ),
}));

const budgets: CategoryBudget[] = [
  { _id: 'b1', categoryId: 'c1', categoryName: 'Comida', month: 3, year: 2026, budgetAmount: 200 },
  { _id: 'b2', categoryId: 'c2', categoryName: 'Ocio', month: 3, year: 2026, budgetAmount: 50 },
];

const mockedUseBudgets = vi.mocked(useAllCategoryBudgets);
const deleteCategoryBudget = vi.fn();

const rowOf = (text: string) => screen.getByText(text).closest('tr') as HTMLElement;

describe('CategoryBudgetsPage', () => {
  beforeEach(() => {
    mockedUseBudgets.mockReset().mockReturnValue({
      categoryBudgets: budgets,
      loading: false,
      error: null,
    });
    deleteCategoryBudget.mockReset().mockResolvedValue(undefined);
    vi.mocked(useDeleteCategoryBudget).mockReturnValue({
      deleteCategoryBudget,
      loading: false,
      error: null,
    });
  });

  it('muestra cada presupuesto con el nombre de su categoría', () => {
    render(<CategoryBudgetsPage />);

    expect(within(rowOf('Comida')).getByText('3')).toBeInTheDocument();
    expect(within(rowOf('Ocio')).getByText('2026')).toBeInTheDocument();
  });

  it('abre el formulario vacío para crear', async () => {
    render(<CategoryBudgetsPage />);

    fireEvent.click(screen.getByRole('button', { name: /añadir presupuesto/i }));

    const form = await screen.findByTestId('budget-form');
    expect(within(form).getByText('nuevo')).toBeInTheDocument();
    expect(screen.getByText('Añadir presupuesto mensual')).toBeInTheDocument();
  });

  it('abre el formulario con el presupuesto de la fila para editar y recarga al guardar', async () => {
    render(<CategoryBudgetsPage />);

    fireEvent.click(within(rowOf('Ocio')).getByLabelText('edit'));

    const form = await screen.findByTestId('budget-form');
    expect(within(form).getByText('b2')).toBeInTheDocument();
    expect(screen.getByText('Editar presupuesto mensual')).toBeInTheDocument();

    fireEvent.click(within(form).getByText('Guardar'));

    await waitFor(() => expect(mockedUseBudgets).toHaveBeenLastCalledWith(1));
  });

  describe('borrado', () => {
    it('no borra si no se confirma', async () => {
      render(<CategoryBudgetsPage />);

      clickDelete('Comida');
      expect(await screen.findByText('¿Borrar el presupuesto?')).toBeInTheDocument();
      await answerConfirm('No');

      expect(deleteCategoryBudget).not.toHaveBeenCalled();
    });

    it('borra al confirmar y vuelve a pedir la lista', async () => {
      const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
      render(<CategoryBudgetsPage />);

      clickDelete('Comida');
      await answerConfirm('Sí');

      await waitFor(() => expect(mockedUseBudgets).toHaveBeenLastCalledWith(1));
      expect(deleteCategoryBudget).toHaveBeenCalledWith('b1');
      expect(success).toHaveBeenCalledWith('Presupuesto borrado');
    });

    it('si falla muestra el error y no vuelve a pedir la lista', async () => {
      const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
      deleteCategoryBudget.mockRejectedValue(new Error('No tienes permiso'));
      render(<CategoryBudgetsPage />);

      clickDelete('Comida');
      await answerConfirm('Sí');

      await waitFor(() => expect(error).toHaveBeenCalledWith('No tienes permiso'));
      expect(mockedUseBudgets).toHaveBeenLastCalledWith(0);
    });
  });
});
