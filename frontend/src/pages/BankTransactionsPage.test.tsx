import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { message } from 'antd';
import { BankTransactionsPage } from './BankTransactionsPage';
import { useImportTransaction } from '../hooks/useImportTransactionMutation';
import { useCreateExpenses } from '../hooks/useExpenseMutations';
import { useCreateIncomes } from '../hooks/useIncomeMutations';
import { useEnabledCategories } from '../hooks/useCategories';
import { useSavingProjects } from '../hooks/useSavingProjects';
import type { BankTransaction } from '../models/bankTransaction';

vi.mock('../hooks/useImportTransactionMutation');
vi.mock('../hooks/useExpenseMutations');
vi.mock('../hooks/useIncomeMutations');
vi.mock('../hooks/useCategories');
vi.mock('../hooks/useSavingProjects');
// El modal busca gastos en la API; aquí no se usa
vi.mock('../components/ListModal.tsx', () => ({ ListModal: () => null }));

const fetchTransactions = vi.fn();
const createExpenses = vi.fn();
const createIncomes = vi.fn();

const expense: BankTransaction = {
  tempId: 'temp-expense',
  // La API envía la fecha como texto DD/MM/YYYY
  date: '05/03/2025' as unknown as Date,
  description: 'Cena',
  amount: 80,
  currency: 'EUR',
  type: 'expense',
  raw: ['05/03/2025', 'Cena', '-80'],
  categoryId: 'cat-1',
};

/** Ingreso vinculado al gasto del mismo extracto por su `tempId`. */
const income: BankTransaction = {
  ...expense,
  tempId: 'temp-income',
  description: 'Bizum de Ana',
  amount: 40,
  type: 'income',
  raw: ['05/03/2025', 'Bizum de Ana', '40'],
  linkedExpenseId: expense.tempId,
};

/** Error de la API: `api/axios.ts` ya pone en `message` el del backend. */
const apiError = (text: string) => new Error(text);

// Por texto: `getByRole` es muy lento con la tabla de Ant Design en jsdom
const saveButton = () => screen.getByText('Confirm & Commit All').closest('button')!;
const processButton = () => screen.getByText('Process File').closest('button')!;

const uploadFile = async (container: HTMLElement) => {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  await userEvent.upload(input, new File(['x'], 'extracto.xlsx'));
  await waitFor(() => expect(processButton()).toBeEnabled());
  await userEvent.click(processButton());
};

const renderWithTransactions = async () => {
  const { container } = render(<BankTransactionsPage />);
  await uploadFile(container);
  await screen.findByText('Detected Transactions (2)');
};

const spyOnError = () => vi.spyOn(message, 'error').mockImplementation(() => undefined as never);

describe('BankTransactionsPage', () => {
  let errorSpy: ReturnType<typeof spyOnError>;

  beforeEach(() => {
    fetchTransactions.mockReset().mockResolvedValue([expense, income]);
    createExpenses.mockReset().mockResolvedValue([]);
    createIncomes.mockReset().mockResolvedValue([]);
    const state = { loading: false, error: null };
    vi.mocked(useImportTransaction).mockReturnValue({ fetchTransactions, ...state });
    vi.mocked(useCreateExpenses).mockReturnValue({ createExpenses, ...state });
    vi.mocked(useCreateIncomes).mockReturnValue({ createIncomes, ...state });
    vi.mocked(useEnabledCategories).mockReturnValue({
      categories: [],
      ...state,
    } as unknown as ReturnType<typeof useEnabledCategories>);
    vi.mocked(useSavingProjects).mockReturnValue({
      savingProjects: [],
      ...state,
    } as unknown as ReturnType<typeof useSavingProjects>);
    errorSpy = spyOnError();
  });

  afterEach(() => errorSpy.mockRestore());

  it('guarda los gastos y los ingresos y vacía la tabla', async () => {
    await renderWithTransactions();

    await userEvent.click(saveButton());

    await waitFor(() =>
      expect(screen.queryByText(/Detected Transactions/)).not.toBeInTheDocument()
    );
    expect(createExpenses).toHaveBeenCalledWith([
      expect.objectContaining({ amount: 80, tempId: 'temp-expense' }),
    ]);
    expect(createIncomes).toHaveBeenCalledWith([
      expect.objectContaining({ amount: 40, linkedExpenseId: 'temp-expense' }),
    ]);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('si fallan los ingresos, al reintentar no duplica los gastos y conserva el vínculo', async () => {
    createIncomes.mockRejectedValueOnce(apiError('El ingreso en la posición 0 no es válido'));
    await renderWithTransactions();

    await userEvent.click(saveButton());

    // Solo queda el ingreso, y sigue mostrando la descripción de su gasto (no el tempId)
    expect(await screen.findByText('Detected Transactions (1)')).toBeInTheDocument();
    expect(screen.getByText('Bizum de Ana')).toBeInTheDocument();
    expect(screen.getByTitle('Cena')).toBeInTheDocument();
    await waitFor(() => expect(errorSpy).toHaveBeenCalledTimes(1));
    expect(errorSpy).toHaveBeenCalledWith(
      'Los gastos se han guardado, pero los ingresos no: El ingreso en la posición 0 no es válido'
    );

    await waitFor(() => expect(saveButton()).not.toHaveClass('ant-btn-loading'));
    await userEvent.click(saveButton());

    await waitFor(() =>
      expect(screen.queryByText(/Detected Transactions/)).not.toBeInTheDocument()
    );
    expect(createExpenses).toHaveBeenCalledTimes(1);
    expect(createIncomes).toHaveBeenCalledTimes(2);
    expect(createIncomes).toHaveBeenLastCalledWith([
      expect.objectContaining({ amount: 40, linkedExpenseId: 'temp-expense' }),
    ]);
  });

  it('si fallan los gastos, no envía los ingresos y conserva todas las filas', async () => {
    createExpenses.mockRejectedValueOnce(apiError('El proyecto de ahorro no existe'));
    await renderWithTransactions();

    await userEvent.click(saveButton());

    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith('El proyecto de ahorro no existe'));
    expect(createIncomes).not.toHaveBeenCalled();
    expect(screen.getByText('Detected Transactions (2)')).toBeInTheDocument();
  });

  it('un segundo clic mientras guarda no envía los gastos otra vez', async () => {
    let finish: (value: unknown[]) => void = () => {};
    createExpenses.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await renderWithTransactions();

    await userEvent.click(saveButton());
    await userEvent.click(saveButton());

    expect(createExpenses).toHaveBeenCalledTimes(1);

    finish([]);
    await waitFor(() =>
      expect(screen.queryByText(/Detected Transactions/)).not.toBeInTheDocument()
    );
  });

  it('si falla la subida, muestra el error y permite reintentar con el mismo fichero', async () => {
    fetchTransactions.mockRejectedValueOnce(apiError('El fichero no es válido'));
    const { container } = render(<BankTransactionsPage />);
    await uploadFile(container);

    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith('El fichero no es válido'));
    await userEvent.click(processButton());

    expect(await screen.findByText('Detected Transactions (2)')).toBeInTheDocument();
    expect(fetchTransactions).toHaveBeenCalledTimes(2);
  });
});
