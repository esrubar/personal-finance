import { render, screen } from '@testing-library/react';
import { CategoryBudgetChart } from './CategoryBudgetChart';
import type { MensualExpenseCompare } from '../../models/mensualExpenseCompare';
import { BUDGET_COLORS } from '../../utils/overviewColors';

const line = (
  categoryName: string,
  spentAmount: number,
  budgetAmount: number
): MensualExpenseCompare => ({ categoryName, spentAmount, budgetAmount, categoryColor: '#000' });

const renderChart = (
  comparison: MensualExpenseCompare[],
  { expenses = 0, budget = 0 }: { expenses?: number; budget?: number } = {}
) =>
  render(
    <CategoryBudgetChart
      expenses={expenses}
      budget={budget}
      comparison={comparison}
      loading={false}
      error={null}
    />
  );

const rowOf = (name: string) => screen.getByText(name).closest('li')!;
const barOf = (name: string) => rowOf(name).querySelector('[data-testid="spent-bar"]')!;
const markerOf = (name: string) => rowOf(name).querySelector('[data-testid="budget-marker"]');

describe('CategoryBudgetChart', () => {
  it('ordena las categorías de mayor a menor gasto', () => {
    renderChart([line('Ocio', 50, 100), line('Comida', 300, 400), line('Casa', 120, 0)]);

    const names = screen
      .getAllByRole('listitem')
      .map((li) => li.querySelector('strong')?.textContent);
    expect(names).toEqual(['Comida', 'Casa', 'Ocio']);
  });

  it('colorea cada categoría según el % gastado de su presupuesto', () => {
    renderChart([
      line('Dentro', 50, 100),
      line('Cerca', 85, 100),
      line('Pasada', 145, 100),
      line('Libre', 30, 0),
    ]);

    expect(rowOf('Dentro')).toHaveAttribute('data-status', 'within');
    expect(barOf('Dentro')).toHaveStyle({ background: BUDGET_COLORS.within });
    expect(rowOf('Cerca')).toHaveAttribute('data-status', 'warning');
    expect(barOf('Cerca')).toHaveStyle({ background: BUDGET_COLORS.warning });
    expect(rowOf('Pasada')).toHaveAttribute('data-status', 'over');
    expect(barOf('Pasada')).toHaveStyle({ background: BUDGET_COLORS.over });
    expect(rowOf('Libre')).toHaveAttribute('data-status', 'noBudget');
  });

  it('muestra lo que queda o lo que se ha pasado de cada presupuesto', () => {
    renderChart([line('Comida', 31, 50), line('Ocio', 145, 100)]);

    expect(rowOf('Comida')).toHaveTextContent('31,00 € / 50,00 €');
    expect(rowOf('Comida')).toHaveTextContent('Quedan 19,00 €');
    expect(rowOf('Ocio')).toHaveTextContent('+45,00 € sobre el presupuesto');
  });

  it('una categoría sin presupuesto muestra el gasto y "Sin presupuesto", sin marca', () => {
    renderChart([line('Ocio', 120, 0)]);

    expect(rowOf('Ocio')).toHaveTextContent('120,00 € · Sin presupuesto');
    expect(rowOf('Ocio')).not.toHaveTextContent('Quedan');
    expect(markerOf('Ocio')).toBeNull();
  });

  it('dibuja todas las barras con la misma escala, la de la mayor cifra', () => {
    renderChart([line('Comida', 100, 200), line('Ocio', 50, 0)]);

    expect(barOf('Comida')).toHaveStyle({ width: '50%' });
    expect(markerOf('Comida')).toHaveStyle({ left: '100%' });
    expect(barOf('Ocio')).toHaveStyle({ width: '25%' });
  });

  it('incluye las categorías con presupuesto y sin gasto', () => {
    renderChart([line('Ropa', 0, 80)]);

    expect(barOf('Ropa')).toHaveStyle({ width: '0%' });
    expect(markerOf('Ropa')).not.toBeNull();
    expect(rowOf('Ropa')).toHaveTextContent('Quedan 80,00 €');
  });

  it('resume el total del mes frente al presupuesto total', () => {
    renderChart([], { expenses: 90, budget: 100 });

    expect(screen.getByText('90%')).toHaveStyle({ color: BUDGET_COLORS.warning });
    expect(screen.getByText(/Gastado 90,00 € de 100,00 €/)).toHaveTextContent('Quedan 10,00 €');
  });

  it('avisa si el mes no tiene presupuesto', () => {
    renderChart([], { expenses: 31, budget: 0 });

    expect(screen.getByText(/Este mes no tiene presupuesto/)).toHaveTextContent('Gastado: 31,00 €');
    expect(screen.queryByText(/%$/)).not.toBeInTheDocument();
  });

  it('muestra un vacío si el mes no tiene gastos ni presupuestos', () => {
    renderChart([]);

    expect(screen.getByText('Este mes no hay gastos ni presupuestos')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });
});
