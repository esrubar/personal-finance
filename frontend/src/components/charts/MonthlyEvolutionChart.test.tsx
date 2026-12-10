import { render, screen } from '@testing-library/react';
import { DualAxes } from '@ant-design/charts';
import { MonthlyEvolutionChart } from './MonthlyEvolutionChart';
import type { Evolution } from '../../models/overview';

// El gráfico no se puede pintar en jsdom: se comprueban las opciones que recibe
vi.mock('@ant-design/charts', () => ({ DualAxes: vi.fn(() => null) }));

const evolution: Evolution[] = [
  { month: 'Ene', type: 'income', value: 1000 },
  { month: 'Feb', type: 'income', value: 200 },
  { month: 'Ene', type: 'expense', value: 400.456 },
  { month: 'Feb', type: 'expense', value: 500 },
];

// Año pasado: se muestran todos los meses que llegan
const YEAR = 2025;

const props = () => vi.mocked(DualAxes).mock.lastCall![0] as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const bars = () => props().children[0];
const line = () => props().children[1];
const points = () => props().children[2];

const renderChart = (overrides: Partial<React.ComponentProps<typeof MonthlyEvolutionChart>> = {}) =>
  render(
    <MonthlyEvolutionChart
      evolution={evolution}
      year={YEAR}
      selectedMonth={2}
      onSelectMonth={vi.fn()}
      {...overrides}
    />
  );

describe('MonthlyEvolutionChart', () => {
  beforeEach(() => vi.mocked(DualAxes).mockClear());

  it('combina barras de ingresos y gastos con una línea de saldo neto', () => {
    renderChart();

    expect(bars()).toMatchObject({ type: 'interval', colorField: 'series' });
    expect(bars().data).toHaveLength(4);
    expect(bars().transform).toEqual([{ type: 'dodgeX' }]);
    expect(line()).toMatchObject({ type: 'line' });
    expect(line().data.map((d: { value: number }) => d.value)).toEqual([1000 - 400.456, -300]);
    // Los puntos son una marca aparte con los mismos datos que la línea
    expect(points()).toMatchObject({ type: 'point', data: line().data });
  });

  it('usa nombres legibles en la leyenda con un color fijo por serie', () => {
    renderChart();

    expect(props().scale.color).toEqual({
      domain: ['Ingresos', 'Gastos', 'Saldo neto'],
      range: ['#52c41a', '#ff4d4f', '#1677ff'],
    });
    expect(line().colorField()).toBe('Saldo neto');
    expect(points().colorField()).toBe('Saldo neto');
  });

  it('pone la leyenda en las barras y no en el nivel superior', () => {
    renderChart();

    // En el nivel superior DualAxes sustituiría los colorField de cada serie
    expect(props()).not.toHaveProperty('legend');
    expect(bars().legend.color.position).toBe('top');
    const marker = bars().legend.color.itemMarker;
    expect(marker('Saldo neto')).toBe('hyphen');
    expect(marker('Ingresos')).toBe('square');
    expect(points().legend).toEqual({ size: false });
  });

  it('no deja que la línea tape los clics de las barras', () => {
    renderChart();

    expect(line().style.pointerEvents).toBe('none');
  });

  it('comparte la escala Y entre barras, línea y puntos con un dominio que incluye el 0', () => {
    renderChart();

    const domain = [-300, 1000];
    expect(bars().scale.y.domain).toEqual(domain);
    expect(line().scale.y.domain).toEqual(domain);
    expect(points().scale.y.domain).toEqual(domain);
    expect(points().scale.size).toEqual({ type: 'identity' });
  });

  it('formatea en euros el tooltip y el eje Y sin redondear los datos', () => {
    renderChart();

    const janExpense = bars().data[1];
    expect(janExpense.value).toBe(400.456);
    expect(bars().tooltip.items[0](janExpense)).toEqual({ name: 'Gastos', value: '400.46€' });
    expect(line().tooltip.items[0](line().data[1])).toEqual({
      name: 'Saldo neto',
      value: '-300€',
    });
    expect(bars().axis.y.labelFormatter(1500)).toBe('1,500€');
  });

  it('resalta el mes seleccionado', () => {
    renderChart({ selectedMonth: 2 });

    const opacity = bars().style.fillOpacity;
    expect(opacity({ monthNumber: 2 })).toBe(1);
    expect(opacity({ monthNumber: 1 })).toBeLessThan(1);
    expect(points().sizeField({ monthNumber: 2 })).toBeGreaterThan(
      points().sizeField({ monthNumber: 1 })
    );
  });

  it('al hacer clic en un elemento cambia al mes correspondiente', () => {
    const onSelectMonth = vi.fn();
    renderChart({ onSelectMonth });

    const on = vi.fn();
    props().onReady({ on });
    expect(on).toHaveBeenCalledWith('click', expect.any(Function));
    const handler = on.mock.calls[0][1];

    handler({ data: { data: { monthNumber: 1 } } });
    expect(onSelectMonth).toHaveBeenCalledWith(1);

    // Clic fuera de un elemento o en la línea (cuyo dato es la serie entera)
    handler({ data: undefined });
    handler(undefined);
    handler({ data: { data: [{ monthNumber: 3 }] } });
    expect(onSelectMonth).toHaveBeenCalledTimes(1);
  });

  it('registra el listener una sola vez por gráfico aunque onReady se llame varias veces', () => {
    renderChart();

    const chart = { on: vi.fn() };
    props().onReady(chart);
    props().onReady(chart);
    expect(chart.on).toHaveBeenCalledTimes(1);
  });

  it('usa el callback más reciente aunque el listener se registre una sola vez', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderChart({ onSelectMonth: first });
    const on = vi.fn();
    props().onReady({ on });

    rerender(
      <MonthlyEvolutionChart
        evolution={evolution}
        year={YEAR}
        selectedMonth={2}
        onSelectMonth={second}
      />
    );
    on.mock.calls[0][1]({ data: { data: { monthNumber: 1 } } });

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(1);
  });

  it('muestra un aviso en vez del gráfico si no hay meses que dibujar', () => {
    renderChart({ year: new Date().getFullYear() + 1 });

    expect(DualAxes).not.toHaveBeenCalled();
    expect(screen.getByText('Sin datos para este año')).toBeInTheDocument();
  });
});
