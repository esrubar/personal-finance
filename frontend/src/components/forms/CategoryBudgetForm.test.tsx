import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { message } from 'antd';
import { CategoryBudgetForm } from './CategoryBudgetForm';
import {
  useCreateCategoryBudget,
  useUpdateCategoryBudget,
} from '../../hooks/useCategoryBudgetMutations';
import { useCategories } from '../../hooks/useCategories';
import type { CategoryBudget } from '../../models/categoryBudget';

vi.mock('../../hooks/useCategoryBudgetMutations');
vi.mock('../../hooks/useCategories');

const createCategoryBudget = vi.fn();
const updateCategoryBudget = vi.fn();

const existingBudget: CategoryBudget = {
  _id: 'budget-1',
  categoryId: 'cat-1',
  categoryName: 'Comida',
  month: 3,
  year: 2026,
  budgetAmount: 200,
};

describe('CategoryBudgetForm', () => {
  beforeEach(() => {
    vi.spyOn(message, 'success').mockReturnValue(undefined as never);
    vi.spyOn(message, 'error').mockReturnValue(undefined as never);
    createCategoryBudget.mockReset().mockResolvedValue({});
    updateCategoryBudget.mockReset().mockResolvedValue({});
    vi.mocked(useCreateCategoryBudget).mockReturnValue({
      createCategoryBudget,
      loading: false,
      error: null,
    });
    vi.mocked(useUpdateCategoryBudget).mockReturnValue({
      updateCategoryBudget,
      loading: false,
      error: null,
    });
    vi.mocked(useCategories).mockReturnValue({
      categories: [
        { _id: 'cat-1', name: 'Comida', isEnabled: true },
        { _id: 'cat-2', name: 'Ocio', isEnabled: true },
      ],
      loading: false,
      error: null,
    } as unknown as ReturnType<typeof useCategories>);
  });

  it('no guarda si faltan el importe y la categoría', async () => {
    render(<CategoryBudgetForm />);

    await userEvent.click(screen.getByRole('button', { name: /añadir presupuesto/i }));

    expect(await screen.findByText('Introduce el importe')).toBeInTheDocument();
    // 'Selecciona una categoría' es también el placeholder: se busca entre los errores de validación
    const errors = screen
      .getAllByText('Selecciona una categoría')
      .filter((el) => el.closest('.ant-form-item-explain-error'));
    expect(errors).toHaveLength(1);
    expect(createCategoryBudget).not.toHaveBeenCalled();
  });

  it('precarga un presupuesto existente y lo actualiza por su id', async () => {
    const onSuccess = vi.fn();
    render(<CategoryBudgetForm initialData={existingBudget} onSuccess={onSuccess} />);

    const amount = screen.getByDisplayValue('200,00');
    expect(screen.getByText('Comida')).toBeInTheDocument();

    await userEvent.clear(amount);
    await userEvent.type(amount, '350');
    await userEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    await waitFor(() => expect(updateCategoryBudget).toHaveBeenCalledTimes(1));
    const [id, payload] = updateCategoryBudget.mock.calls[0];
    expect(id).toBe('budget-1');
    expect(payload).toEqual({ categoryId: 'cat-1', month: 3, year: 2026, budgetAmount: 350 });
    expect(message.success).toHaveBeenCalledWith('Presupuesto actualizado');
    expect(onSuccess).toHaveBeenCalled();
    expect(createCategoryBudget).not.toHaveBeenCalled();
  });

  it('muestra el mensaje del backend si el presupuesto está repetido y no cierra', async () => {
    const onSuccess = vi.fn();
    updateCategoryBudget.mockRejectedValue(
      new Error('Ya existe un presupuesto para esta categoría en ese mes')
    );
    render(<CategoryBudgetForm initialData={existingBudget} onSuccess={onSuccess} />);

    await userEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    await waitFor(() =>
      expect(message.error).toHaveBeenCalledWith(
        'Ya existe un presupuesto para esta categoría en ese mes'
      )
    );
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
