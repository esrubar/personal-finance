import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { message } from 'antd';
import { ExpenseForm } from './ExpenseForm';
import { useCreateExpense, useUpdateExpense } from '../../hooks/useExpenseMutations';
import { useCategories } from '../../hooks/useCategories';
import { useSavingProjects } from '../../hooks/useSavingProjects';
import type { Expense } from '../../models/expense';
import { useTagCatalog } from '../../hooks/useTagCatalog';
import type { Tag } from '../../models/tag';

vi.mock('../../hooks/useTagCatalog');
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

const tags: Tag[] = [
  { _id: 't1', name: 'Oporto', color: 'blue', isEnabled: true },
  { _id: 't2', name: 'Hotel', color: 'green', isEnabled: true },
];

describe('ExpenseForm', () => {
  beforeEach(() => {
    vi.mocked(useTagCatalog).mockReturnValue({ tags, addTag: vi.fn() });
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

    await userEvent.click(screen.getByRole('button', { name: /añadir gasto/i }));

    expect(await screen.findByText('Introduce el importe')).toBeInTheDocument();
    expect(screen.getByText('Introduce una descripción')).toBeInTheDocument();
    expect(screen.getByText('Selecciona una categoría')).toBeInTheDocument();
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
    await userEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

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

  it('al editar conserva los tags que ya tenía y, si se quita el último, envía la lista vacía', async () => {
    const initialTags = [{ _id: 't1', name: 'Oporto', color: 'blue' as const }];
    render(<ExpenseForm initialData={{ ...existingExpense, tags: initialTags }} />);
    const save = () => userEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    expect(screen.getByText('Oporto')).toBeInTheDocument();
    await save();
    await waitFor(() => expect(updateExpense).toHaveBeenCalledTimes(1));
    expect(updateExpense.mock.calls[0][1]).toMatchObject({ tagIds: ['t1'], tags: undefined });

    const tag = screen.getByText('Oporto').closest('.ant-tag')!;
    await userEvent.click(tag.querySelector('.ant-tag-close-icon')!);
    await save();
    await waitFor(() => expect(updateExpense).toHaveBeenCalledTimes(2));
    expect(updateExpense.mock.calls[1][1]).toMatchObject({ tagIds: [] });
  });
});
