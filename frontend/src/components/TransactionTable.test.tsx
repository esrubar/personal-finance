import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TransactionTable } from './TransactionTable';
import type { BankTransaction } from '../models/bankTransaction';
import type { SavingProject } from '../models/savingProject';
import { mockMobileViewport } from '../test/mobileViewport';

// El modal busca gastos en la API; aquí se sustituye por un botón que elige un gasto ya guardado
vi.mock('./ListModal.tsx', () => ({
  ListModal: ({
    isModalOpen,
    onSelectExpense,
  }: {
    isModalOpen: boolean;
    onSelectExpense: (expenseId: string, description?: string) => void;
  }) =>
    isModalOpen ? (
      <button onClick={() => onSelectExpense('db-1', 'Cena')}>Pick expense</button>
    ) : null,
}));

const savingProjects = [
  { _id: 'proj-1', name: 'Viaje', amount: 100, status: 'active' },
  { _id: 'proj-2', name: 'Coche', amount: 200, status: 'active' },
] as SavingProject[];

const expense: BankTransaction = {
  tempId: 'temp-1',
  // La API envía la fecha como texto DD/MM/YYYY
  date: '05/03/2025',
  description: 'Vuelos',
  amount: 80,
  currency: 'EUR',
  type: 'expense',
  raw: ['05/03/2025', 'Vuelos', '-80'],
  categoryId: 'cat-1',
};

const renderTable = (transaction: BankTransaction, savedExpenses: BankTransaction[] = []) =>
  render(
    <TransactionTable
      transactions={[transaction]}
      savedExpenses={savedExpenses}
      categories={[]}
      savingProjects={savingProjects}
      tags={[]}
      onCreateTag={vi.fn()}
      onTagsChange={vi.fn()}
      onChange={vi.fn()}
      onDelete={vi.fn()}
      onSelectionChange={vi.fn()}
    />
  );

describe('TransactionTable', () => {
  it('muestra el proyecto de ahorro elegido para un gasto', () => {
    renderTable({ ...expense, projectId: 'proj-2' });

    expect(screen.getByText('Coche')).toBeInTheDocument();
    expect(screen.queryByText('Elige proyecto')).not.toBeInTheDocument();
  });

  it('muestra el texto de ayuda si el gasto no tiene proyecto', () => {
    renderTable(expense);

    expect(screen.getByText('Elige proyecto')).toBeInTheDocument();
  });

  it.each([
    { type: 'expense' as const, color: 'rgb(255, 77, 79)' },
    { type: 'income' as const, color: 'rgb(82, 196, 26)' },
  ])('el importe de un $type se ve en su color y en negrita', ({ type, color }) => {
    renderTable({ ...expense, type });

    const amount = screen.getByDisplayValue('80,00');
    expect(amount.style.color).toBe(color);
    expect(amount.style.fontWeight).toBe('600');
  });

  it('un ingreso vinculado a un gasto ya guardado muestra la descripción del gasto', () => {
    const income: BankTransaction = {
      ...expense,
      tempId: 'temp-2',
      description: 'Bizum de Ana',
      type: 'income',
      raw: ['05/03/2025', 'Bizum de Ana', '40'],
      linkedExpenseId: expense.tempId,
    };

    renderTable(income, [expense]);

    expect(screen.getByTitle('Vuelos')).toBeInTheDocument();
    expect(screen.queryByTitle('temp-1')).not.toBeInTheDocument();
  });

  it('un gasto elegido en el modal sigue entre las opciones tras vincularlo', () => {
    const income: BankTransaction = {
      ...expense,
      tempId: 'temp-2',
      description: 'Bizum de Ana',
      type: 'income',
      raw: ['05/03/2025', 'Bizum de Ana', '40'],
    };
    // Como la página: al cambiar un campo, `transactions` pasa a ser un array nuevo
    const Page = () => {
      const [transactions, setTransactions] = useState([income]);
      return (
        <TransactionTable
          transactions={transactions}
          savedExpenses={[]}
          categories={[]}
          savingProjects={savingProjects}
          tags={[]}
          onCreateTag={vi.fn()}
          onTagsChange={vi.fn()}
          onChange={(value, record, field) =>
            setTransactions((prev) =>
              prev.map((t) => (t.tempId === record.tempId ? { ...t, [field]: value } : t))
            )
          }
          onDelete={vi.fn()}
          onSelectionChange={vi.fn()}
        />
      );
    };
    render(<Page />);

    // El último desplegable de la fila es el de "Gasto vinculado"
    const comboboxes = screen.getAllByRole('combobox');
    fireEvent.mouseDown(comboboxes[comboboxes.length - 1]);
    fireEvent.click(screen.getByText('Buscar otro gasto'));
    fireEvent.click(screen.getByText('Pick expense'));

    // Sigue entre las opciones del desplegable (antes se perdía al cambiar `transactions`)
    expect(document.querySelector('.ant-select-item-option[title="Cena"]')).not.toBeNull();
    expect(screen.queryByTitle('db-1')).not.toBeInTheDocument();
  });

  it('avisa de un duplicado probable con los datos del movimiento guardado', () => {
    renderTable({
      ...expense,
      duplicate: {
        level: 'probable',
        movement: {
          _id: 'db-1',
          description: 'Vuelos Roma',
          transactionDate: '2025-02-28T00:00:00.000Z',
        },
      },
    });

    expect(screen.getByText('Duplicado probable')).toBeInTheDocument();
    expect(screen.getByText('Guardado: Vuelos Roma · 28/02/2025')).toBeInTheDocument();
  });

  it('distingue un posible duplicado y admite que no tenga descripción', () => {
    renderTable({ ...expense, duplicate: { level: 'possible', movement: { _id: 'db-1' } } });

    expect(screen.getByText('Posible duplicado')).toBeInTheDocument();
    expect(screen.getByText('Guardado: sin descripción')).toBeInTheDocument();
  });

  it('indica que la categoría es una sugerencia solo mientras no se cambia', () => {
    const { unmount } = renderTable({ ...expense, suggestedCategoryId: 'cat-1' });
    expect(screen.getByText('Sugerida')).toBeInTheDocument();
    unmount();

    renderTable({ ...expense, categoryId: 'cat-2', suggestedCategoryId: 'cat-1' });
    expect(screen.queryByText('Sugerida')).not.toBeInTheDocument();
  });

  it('trata por separado dos filas idénticas del extracto', () => {
    const onSelectionChange = vi.fn();
    render(
      <TransactionTable
        transactions={[expense, { ...expense, tempId: 'temp-2' }]}
        savedExpenses={[]}
        categories={[]}
        savingProjects={savingProjects}
        tags={[]}
        onCreateTag={vi.fn()}
        onTagsChange={vi.fn()}
        onChange={vi.fn()}
        onDelete={vi.fn()}
        onSelectionChange={onSelectionChange}
      />
    );

    fireEvent.click(screen.getAllByLabelText('Guardar Vuelos')[0]);

    expect(onSelectionChange).toHaveBeenCalledWith(['temp-2']);
  });

  it('en el móvil cada ficha muestra solo los campos de su tipo de movimiento', () => {
    const restore = mockMobileViewport();

    const { unmount } = renderTable(expense);
    expect(screen.getByText('Marcar todos')).toBeInTheDocument();
    expect(screen.getByText('Elige proyecto')).toBeInTheDocument();
    expect(screen.queryByText('Elige gasto')).not.toBeInTheDocument();
    unmount();

    renderTable({ ...expense, type: 'income' });
    expect(screen.getByText('Elige gasto')).toBeInTheDocument();
    expect(screen.queryByText('Elige proyecto')).not.toBeInTheDocument();
    restore();
  });
});
