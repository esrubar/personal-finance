import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { message } from 'antd';
import { IncomeForm } from './IncomeForm';
import { useCreateIncome, useUpdateIncome } from '../../hooks/useIncomeMutations';
import { useCategories } from '../../hooks/useCategories';
import { useExpense, useExpensesByDescription } from '../../hooks/useExpenses';
import type { Expense } from '../../models/expense';
import type { Income } from '../../models/income';
import { useTagCatalog } from '../../hooks/useTagCatalog';
import type { Tag } from '../../models/tag';

vi.mock('../../hooks/useTagCatalog');
vi.mock('../../hooks/useIncomeMutations');
vi.mock('../../hooks/useCategories');
vi.mock('../../hooks/useExpenses');

const updateIncome = vi.fn();

const linkedExpense: Expense = {
  _id: 'exp-1',
  amount: 42.5,
  description: 'Cena con amigos',
  category: { _id: 'cat-1', name: 'Comida' },
};

const existingIncome: Income = {
  _id: 'inc-1',
  amount: 20,
  description: 'Bizum',
  transactionDate: '2025-03-05T00:00:00.000Z',
  category: { _id: 'cat-1', name: 'Comida' },
  linkedExpenseId: 'exp-1',
};

const mockLinkedExpense = (result: Partial<ReturnType<typeof useExpense>>) =>
  vi.mocked(useExpense).mockReturnValue({ expense: null, loading: false, error: null, ...result });

const mockSearch = (expenses: Expense[] | null) =>
  vi.mocked(useExpensesByDescription).mockReturnValue({ expenses, loading: false, error: null });

const submit = () => userEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

const tags: Tag[] = [
  { _id: 't1', name: 'Oporto', color: 'blue', isEnabled: true },
  { _id: 't2', name: 'Hotel', color: 'green', isEnabled: true },
];

describe('IncomeForm', () => {
  beforeEach(() => {
    vi.mocked(useTagCatalog).mockReturnValue({ tags, addTag: vi.fn() });
    vi.spyOn(message, 'success').mockReturnValue(undefined as never);
    updateIncome.mockReset().mockResolvedValue({});
    vi.mocked(useCreateIncome).mockReturnValue({
      createIncome: vi.fn(),
    } as unknown as ReturnType<typeof useCreateIncome>);
    vi.mocked(useUpdateIncome).mockReturnValue({
      updateIncome,
    } as unknown as ReturnType<typeof useUpdateIncome>);
    vi.mocked(useCategories).mockReturnValue({
      categories: [{ _id: 'cat-1', name: 'Comida', isEnabled: true }],
      loading: false,
      error: null,
    } as unknown as ReturnType<typeof useCategories>);
    mockLinkedExpense({ expense: linkedExpense });
    mockSearch(null);
  });

  it('al editar muestra la descripción del gasto vinculado y conserva el vínculo', async () => {
    render(<IncomeForm initialData={existingIncome} />);

    expect(useExpense).toHaveBeenCalledWith('exp-1');
    expect(screen.getByText(/Cena con amigos/)).toBeInTheDocument();
    expect(screen.queryByText('exp-1')).not.toBeInTheDocument();

    await submit();
    await waitFor(() => expect(updateIncome).toHaveBeenCalledTimes(1));
    expect(updateIncome.mock.calls[0][1]).toMatchObject({
      linkedExpenseId: 'exp-1',
      transactionDate: '2025-03-05',
    });
  });

  it('no muestra el id mientras carga el gasto ni si no se puede cargar', () => {
    mockLinkedExpense({ loading: true });
    const { rerender } = render(<IncomeForm initialData={existingIncome} />);
    expect(screen.getByText('Cargando gasto...')).toBeInTheDocument();

    mockLinkedExpense({ error: new Error('500') });
    rerender(<IncomeForm initialData={existingIncome} />);
    expect(screen.getByText('Gasto no disponible')).toBeInTheDocument();
    expect(screen.queryByText('exp-1')).not.toBeInTheDocument();
  });

  it('no duplica el gasto vinculado si también sale en la búsqueda', async () => {
    mockSearch([linkedExpense, { ...linkedExpense, _id: 'exp-2', description: 'Taxi' }]);
    render(<IncomeForm initialData={existingIncome} />);

    await userEvent.click(screen.getByLabelText('Vincular a un gasto'));

    expect(await screen.findByText(/Taxi/)).toBeInTheDocument();
    expect(document.querySelectorAll('.ant-select-item-option')).toHaveLength(2);
  });

  it('envía null al quitar el gasto vinculado', async () => {
    const { container } = render(<IncomeForm initialData={existingIncome} />);

    fireEvent.click(container.querySelector('.ant-select-clear')!);
    await submit();

    await waitFor(() => expect(updateIncome).toHaveBeenCalledTimes(1));
    expect(updateIncome.mock.calls[0][1]).toMatchObject({ linkedExpenseId: null });
  });

  it('al editar conserva los tags que ya tenía y, si se quita el último, envía la lista vacía', async () => {
    const initialTags = [{ _id: 't1', name: 'Oporto', color: 'blue' as const }];
    render(<IncomeForm initialData={{ ...existingIncome, tags: initialTags }} />);
    const save = () => userEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    expect(screen.getByText('Oporto')).toBeInTheDocument();
    await save();
    await waitFor(() => expect(updateIncome).toHaveBeenCalledTimes(1));
    expect(updateIncome.mock.calls[0][1]).toMatchObject({ tagIds: ['t1'], tags: undefined });

    const tag = screen.getByText('Oporto').closest('.ant-tag')!;
    await userEvent.click(tag.querySelector('.ant-tag-close-icon')!);
    await save();
    await waitFor(() => expect(updateIncome).toHaveBeenCalledTimes(2));
    expect(updateIncome.mock.calls[1][1]).toMatchObject({ tagIds: [] });
  });
});
