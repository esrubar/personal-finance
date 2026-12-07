import { render, screen } from '@testing-library/react';
import { TransactionTable } from './TransactionTable';
import type { BankTransaction } from '../models/bankTransaction';
import type { SavingProject } from '../models/savingProject';

// El modal busca gastos en la API; aquí solo se prueba la tabla
vi.mock('./ListModal.tsx', () => ({ ListModal: () => null }));

const savingProjects = [
  { _id: 'proj-1', name: 'Viaje', amount: 100, status: 'active' },
  { _id: 'proj-2', name: 'Coche', amount: 200, status: 'active' },
] as SavingProject[];

const expense: BankTransaction = {
  tempId: 'temp-1',
  // La API envía la fecha como texto DD/MM/YYYY
  date: '05/03/2025' as unknown as Date,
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
      onChange={vi.fn()}
      onDelete={vi.fn()}
    />
  );

describe('TransactionTable', () => {
  it('muestra el proyecto de ahorro elegido para un gasto', () => {
    renderTable({ ...expense, projectId: 'proj-2' });

    expect(screen.getByText('Coche')).toBeInTheDocument();
    expect(screen.queryByText('Link saving goal')).not.toBeInTheDocument();
  });

  it('muestra el texto de ayuda si el gasto no tiene proyecto', () => {
    renderTable(expense);

    expect(screen.getByText('Link saving goal')).toBeInTheDocument();
  });

  it.each([
    { type: 'expense' as const, color: 'rgb(255, 77, 79)' },
    { type: 'income' as const, color: 'rgb(82, 196, 26)' },
  ])('el importe de un $type se ve en su color y en negrita', ({ type, color }) => {
    renderTable({ ...expense, type });

    const amount = screen.getByDisplayValue('80');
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
});
