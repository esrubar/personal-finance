import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { message } from 'antd';
import { ExpenseForm } from './ExpenseForm';
import { useCreateExpense, useUpdateExpense } from '../../hooks/useExpenseMutations';
import { useCategories } from '../../hooks/useCategories';
import { useSavingProjects } from '../../hooks/useSavingProjects';
import type { Expense } from '../../models/expense';

vi.mock('../../hooks/useExpenseMutations');
vi.mock('../../hooks/useCategories');
vi.mock('../../hooks/useSavingProjects');

const createExpense = vi.fn();
const updateExpense = vi.fn();

const existingExpense: Expense = {
  _id: 'exp-1',
  amount: 42.5,
  description: 'Mercadona',
  transactionDate: '2025-03-05T00:00:00.000Z',
  category: { _id: 'cat-1', name: 'Comida' },
};

describe('ExpenseForm', () => {
  beforeEach(() => {
    vi.spyOn(message, 'success').mockReturnValue(undefined as never);
    createExpense.mockReset().mockResolvedValue({});
    updateExpense.mockReset().mockResolvedValue({});
    vi.mocked(useCreateExpense).mockReturnValue({ createExpense, loading: false, error: null });
    vi.mocked(useUpdateExpense).mockReturnValue({
      updateExpense,
      loading: false,
      error: null,
    } as unknown as ReturnType<typeof useUpdateExpense>);
    vi.mocked(useCategories).mockReturnValue({
      categories: [{ _id: 'cat-1', name: 'Comida', isEnabled: true }],
      loading: false,
      error: null,
    } as unknown as ReturnType<typeof useCategories>);
    vi.mocked(useSavingProjects).mockReturnValue({
      savingProjects: [],
      loading: false,
      error: null,
    } as unknown as ReturnType<typeof useSavingProjects>);
  });

  it('no guarda si faltan campos obligatorios', async () => {
    render(<ExpenseForm />);

    await userEvent.click(screen.getByRole('button', { name: /log expense record/i }));

    expect(await screen.findByText('Please specify the amount spent')).toBeInTheDocument();
    expect(screen.getByText('Please enter a transaction description')).toBeInTheDocument();
    expect(screen.getByText('Please map this to a tracking category')).toBeInTheDocument();
    expect(createExpense).not.toHaveBeenCalled();
  });

  it('precarga un gasto existente y lo actualiza con el payload que espera la API', async () => {
    const onSuccess = vi.fn();
    render(<ExpenseForm initialData={existingExpense} onSuccess={onSuccess} />);

    expect(screen.getByDisplayValue('Mercadona')).toBeInTheDocument();
    expect(screen.getByText('Comida')).toBeInTheDocument();

    const description = screen.getByDisplayValue('Mercadona');
    await userEvent.clear(description);
    await userEvent.type(description, 'Mercadona centro');
    await userEvent.click(screen.getByRole('button', { name: /update transaction entry/i }));

    await waitFor(() => expect(updateExpense).toHaveBeenCalledTimes(1));
    const [id, payload] = updateExpense.mock.calls[0];
    expect(id).toBe('exp-1');
    expect(payload).toMatchObject({
      amount: 42.5,
      description: 'Mercadona centro',
      category: { _id: 'cat-1' },
      projectId: null,
      savingProject: undefined,
    });
    // Se reenvía el mismo día, sin hora
    expect(payload.transactionDate).toBe('2025-03-05');
    expect(onSuccess).toHaveBeenCalled();
    expect(createExpense).not.toHaveBeenCalled();
  });
});
