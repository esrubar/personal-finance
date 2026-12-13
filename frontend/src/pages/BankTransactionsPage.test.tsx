import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { message } from 'antd';
import { BankTransactionsPage } from './BankTransactionsPage';
import { useImportTransaction } from '../hooks/useImportTransactionMutation';
import { useCreateExpenses } from '../hooks/useExpenseMutations';
import { useCreateIncomes } from '../hooks/useIncomeMutations';
import { useEnabledCategories } from '../hooks/useCategories';
import { useSavingProjects } from '../hooks/useSavingProjects';
import type { BankTransaction } from '../models/bankTransaction';
import { useTagCatalog } from '../hooks/useTagCatalog';
import type { Tag } from '../models/tag';

vi.mock('../hooks/useTagCatalog');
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
  date: '05/03/2025',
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
const saveButton = () => screen.getByText('Guardar todo').closest('button')!;
const processButton = () => screen.getByText('Procesar archivo').closest('button')!;

const uploadFile = async (container: HTMLElement) => {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  await userEvent.upload(input, new File(['x'], 'extracto.xlsx'));
  await waitFor(() => expect(processButton()).toBeEnabled());
  await userEvent.click(processButton());
};

const renderWithTransactions = async () => {
  const { container } = render(<BankTransactionsPage />);
  await uploadFile(container);
  await screen.findByText('Movimientos detectados (2)');
};

const spyOnError = () => vi.spyOn(message, 'error').mockImplementation(() => undefined as never);

const tags: Tag[] = [
  { _id: 't1', name: 'Oporto', color: 'blue', isEnabled: true },
  { _id: 't2', name: 'Hotel', color: 'green', isEnabled: true },
];

describe('BankTransactionsPage', () => {
  let errorSpy: ReturnType<typeof spyOnError>;

  beforeEach(() => {
    vi.mocked(useTagCatalog).mockReturnValue({ tags, addTag: vi.fn() });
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
      expect(screen.queryByText(/Movimientos detectados/)).not.toBeInTheDocument()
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
    expect(await screen.findByText('Movimientos detectados (1)')).toBeInTheDocument();
    expect(screen.getByText('Bizum de Ana')).toBeInTheDocument();
    expect(screen.getByTitle('Cena')).toBeInTheDocument();
    await waitFor(() => expect(errorSpy).toHaveBeenCalledTimes(1));
    expect(errorSpy).toHaveBeenCalledWith(
      'Los gastos se han guardado, pero los ingresos no: El ingreso en la posición 0 no es válido'
    );

    await waitFor(() => expect(saveButton()).not.toHaveClass('ant-btn-loading'));
    await userEvent.click(saveButton());

    await waitFor(() =>
      expect(screen.queryByText(/Movimientos detectados/)).not.toBeInTheDocument()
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
    expect(screen.getByText('Movimientos detectados (2)')).toBeInTheDocument();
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
      expect(screen.queryByText(/Movimientos detectados/)).not.toBeInTheDocument()
    );
  });

  it('si falla la subida, muestra el error y permite reintentar con el mismo fichero', async () => {
    fetchTransactions.mockRejectedValueOnce(apiError('El fichero no es válido'));
    const { container } = render(<BankTransactionsPage />);
    await uploadFile(container);

    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith('El fichero no es válido'));
    await userEvent.click(processButton());

    expect(await screen.findByText('Movimientos detectados (2)')).toBeInTheDocument();
    expect(fetchTransactions).toHaveBeenCalledTimes(2);
  });

  describe('duplicados y categoría sugerida', () => {
    /** El gasto del extracto ya está guardado como `db-1`. */
    const duplicated: BankTransaction = {
      ...expense,
      duplicate: { level: 'probable', movement: { _id: 'db-1', description: 'Cena' } },
    };
    const rowCheckbox = (description: string) => screen.getByLabelText(`Guardar ${description}`);

    it('un duplicado probable sale desmarcado y no se guarda; su ingreso se vincula al existente', async () => {
      fetchTransactions.mockResolvedValue([duplicated, income]);
      await renderWithTransactions();

      expect(rowCheckbox('Cena')).not.toBeChecked();
      expect(
        screen.getByText('1 movimiento está desmarcado y no se va a guardar')
      ).toBeInTheDocument();
      await userEvent.click(saveButton());

      await waitFor(() =>
        expect(createIncomes).toHaveBeenCalledWith([
          expect.objectContaining({ amount: 40, linkedExpenseId: 'db-1' }),
        ])
      );
      expect(createExpenses).not.toHaveBeenCalled();
    });

    it('un duplicado probable se guarda si se marca', async () => {
      fetchTransactions.mockResolvedValue([duplicated, income]);
      await renderWithTransactions();

      await userEvent.click(rowCheckbox('Cena'));
      expect(screen.queryByText(/desmarcado/)).not.toBeInTheDocument();
      await userEvent.click(saveButton());

      await waitFor(() =>
        expect(createIncomes).toHaveBeenCalledWith([
          expect.objectContaining({ linkedExpenseId: 'temp-expense' }),
        ])
      );
      expect(createExpenses).toHaveBeenCalledWith([
        expect.objectContaining({ tempId: 'temp-expense' }),
      ]);
    });

    it('un posible duplicado avisa, pero sigue marcado', async () => {
      const possible = {
        ...expense,
        duplicate: { level: 'possible' as const, movement: { _id: 'db-1' } },
      };
      fetchTransactions.mockResolvedValue([possible, income]);
      await renderWithTransactions();

      expect(screen.getByText('Posible duplicado')).toBeInTheDocument();
      expect(rowCheckbox('Cena')).toBeChecked();
    });

    it('no guarda nada si un ingreso está vinculado a un gasto desmarcado que no existía', async () => {
      await renderWithTransactions();

      await userEvent.click(rowCheckbox('Cena'));
      await userEvent.click(saveButton());

      expect(errorSpy).toHaveBeenCalledWith(
        '"Bizum de Ana" está vinculado a un gasto desmarcado: márcalo o quita el vínculo'
      );
      expect(createExpenses).not.toHaveBeenCalled();
      expect(createIncomes).not.toHaveBeenCalled();
    });

    it('sin ninguna fila marcada no se puede guardar', async () => {
      await renderWithTransactions();

      await userEvent.click(rowCheckbox('Cena'));
      await userEvent.click(rowCheckbox('Bizum de Ana'));

      expect(saveButton()).toBeDisabled();
      expect(
        screen.getByText('2 movimientos están desmarcados y no se van a guardar')
      ).toBeInTheDocument();
    });

    it('guarda la categoría sugerida', async () => {
      fetchTransactions.mockResolvedValue([
        { ...expense, categoryId: undefined, suggestedCategoryId: 'cat-9' },
        income,
      ]);
      await renderWithTransactions();

      await userEvent.click(saveButton());

      await waitFor(() =>
        expect(createExpenses).toHaveBeenCalledWith([
          expect.objectContaining({ category: expect.objectContaining({ _id: 'cat-9' }) }),
        ])
      );
    });
  });

  it('guarda cada movimiento con los tags elegidos en su fila', async () => {
    await renderWithTransactions();

    for (const [row, tag] of [
      ['Cena', 'Oporto'],
      ['Bizum de Ana', 'Hotel'],
    ]) {
      const select = screen.getByRole('combobox', { name: `Tags de ${row}` });
      fireEvent.change(select, { target: { value: tag } });
      fireEvent.keyDown(select, { key: 'Enter', keyCode: 13 });
    }
    await userEvent.click(saveButton());

    await waitFor(() => expect(createIncomes).toHaveBeenCalled());
    expect(createExpenses).toHaveBeenCalledWith([expect.objectContaining({ tagIds: ['t1'] })]);
    expect(createIncomes).toHaveBeenCalledWith([expect.objectContaining({ tagIds: ['t2'] })]);
  });
});
