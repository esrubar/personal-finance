import { describe, expect, it } from 'vitest';
import { describeCounts } from './countSummary';

const gastos = (count: number) => ({ count, singular: 'gasto', plural: 'gastos' });
const ingresos = (count: number) => ({ count, singular: 'ingreso', plural: 'ingresos' });
const presupuestos = (count: number) => ({
  count,
  singular: 'presupuesto',
  plural: 'presupuestos',
});

describe('describeCounts', () => {
  it('devuelve una cadena vacía si todo es cero', () => {
    expect(describeCounts([gastos(0), ingresos(0)])).toBe('');
  });

  it('usa el singular para 1 y el plural para el resto', () => {
    expect(describeCounts([gastos(1)])).toBe('1 gasto');
    expect(describeCounts([gastos(3)])).toBe('3 gastos');
  });

  it('omite los ceros y une con comas y "y"', () => {
    expect(describeCounts([gastos(2), ingresos(0), presupuestos(1)])).toBe(
      '2 gastos y 1 presupuesto',
    );
    expect(describeCounts([gastos(3), ingresos(1), presupuestos(2)])).toBe(
      '3 gastos, 1 ingreso y 2 presupuestos',
    );
  });
});
