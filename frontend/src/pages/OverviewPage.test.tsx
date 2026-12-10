import { render, screen } from '@testing-library/react';
import { Column, Pie } from '@ant-design/charts';
import { OverviewPage } from './OverviewPage';
import { useMensualStats } from '../hooks/useOverview';
import { useSavingProjects } from '../hooks/useSavingProjects';
import type { OverviewData } from '../models/overview';

vi.mock('../hooks/useOverview');
vi.mock('../hooks/useSavingProjects');
// Los gráficos no se pueden pintar en jsdom: se comprueban las opciones que reciben
vi.mock('@ant-design/charts', () => ({ Column: vi.fn(() => null), Pie: vi.fn(() => null) }));

const overviewData: OverviewData = {
  stats: { income: 1500, expenses: 31, savings: 0, budget: 100 },
  evolution: [
    { month: 'Nov', type: 'expense', value: 20.456 },
    { month: 'Nov', type: 'income', value: 1500 },
  ],
  monthlyComparison: {
    comparison: [],
    spentByNames: [{ categoryName: 'Comida', spentAmount: 31 }],
  },
};

const propsOf = (chart: typeof Column | typeof Pie) => vi.mocked(chart).mock.lastCall![0];

// Opciones de @ant-design/charts v1 que la v2 ignora
const V1_OPTIONS = ['isGroup', 'seriesField', 'color', 'columnStyle', 'appendPadding'];

describe('OverviewPage', () => {
  beforeEach(() => {
    vi.mocked(useMensualStats).mockReturnValue({ overviewData, loading: false, error: null });
    vi.mocked(useSavingProjects).mockReturnValue({
      savingProjects: [],
      loading: false,
      error: null,
    });
  });

  it('agrupa ingresos y gastos en el gráfico de evolución con un color fijo por tipo', () => {
    render(<OverviewPage />);

    const props = propsOf(Column);
    expect(props).toMatchObject({
      xField: 'month',
      yField: 'value',
      colorField: 'type',
      group: true,
      scale: { color: { domain: ['income', 'expense'], range: ['#52c41a', '#ff4d4f'] } },
    });
    expect(props.data).toEqual([
      { month: 'Nov', type: 'expense', value: 20.46 },
      { month: 'Nov', type: 'income', value: 1500 },
    ]);
  });

  it('no usa opciones de la v1 en los gráficos', () => {
    render(<OverviewPage />);

    for (const chart of [Column, Pie]) {
      for (const option of V1_OPTIONS) expect(propsOf(chart)).not.toHaveProperty(option);
    }
  });
  it('muestra un aviso en vez de un porcentaje si el mes no tiene presupuesto', () => {
    vi.mocked(useMensualStats).mockReturnValue({
      overviewData: { ...overviewData, stats: { ...overviewData.stats, budget: 0 } },
      loading: false,
      error: null,
    });

    render(<OverviewPage />);

    expect(screen.getByText(/Este mes no tiene presupuesto/)).toHaveTextContent('Gastado: 31€');
    expect(screen.queryByText(/%$/)).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('muestra "Sin presupuesto" y el gasto en una categoría sin presupuesto, sin barra', () => {
    vi.mocked(useMensualStats).mockReturnValue({
      overviewData: {
        ...overviewData,
        monthlyComparison: {
          ...overviewData.monthlyComparison,
          comparison: [
            { categoryName: 'Ocio', budgetAmount: 0, spentAmount: 120, categoryColor: '#000' },
            { categoryName: 'Comida', budgetAmount: 50, spentAmount: 31, categoryColor: '#fff' },
          ],
        },
      },
      loading: false,
      error: null,
    });

    render(<OverviewPage />);

    const ocio = screen.getByText('Ocio').closest('li')!;
    expect(ocio).toHaveTextContent('120€ · Sin presupuesto');
    expect(ocio).not.toHaveTextContent('/ 1€');
    expect(ocio.querySelector('[role="progressbar"]')).toBeNull();

    const comida = screen.getByText('Comida').closest('li')!;
    expect(comida).toHaveTextContent('31€ / 50€');
    expect(comida.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  describe('estados de carga y error', () => {
    const savingProjects = [{ _id: 'p1', name: 'Viaje', amount: 300, goal: 1000 }] as never;

    beforeEach(() => vi.mocked(Column).mockClear());

    it('muestra esqueletos y ningún importe mientras carga', () => {
      vi.mocked(useMensualStats).mockReturnValue({ overviewData, loading: true, error: null });
      vi.mocked(useSavingProjects).mockReturnValue({
        savingProjects: [],
        loading: true,
        error: null,
      });

      const { container } = render(<OverviewPage />);

      expect(container.querySelector('.ant-skeleton')).not.toBeNull();
      expect(screen.queryByText(/€/)).not.toBeInTheDocument();
      expect(screen.queryByText('0')).not.toBeInTheDocument();
      expect(screen.queryByText(/presupuesto/)).not.toBeInTheDocument();
      expect(screen.queryByText(/No active savings projects/)).not.toBeInTheDocument();
      expect(Column).not.toHaveBeenCalled();
      expect(Pie).not.toHaveBeenCalled();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('avisa si falla el resumen y sigue mostrando los proyectos de ahorro', () => {
      vi.mocked(useMensualStats).mockReturnValue({
        overviewData,
        loading: false,
        error: new Error('boom'),
      });
      vi.mocked(useSavingProjects).mockReturnValue({ savingProjects, loading: false, error: null });

      render(<OverviewPage />);

      expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar el resumen del mes.');
      expect(screen.queryByText('0')).not.toBeInTheDocument();
      expect(screen.getAllByText('–')).toHaveLength(4);
      expect(Column).not.toHaveBeenCalled();
      expect(screen.getByText('Viaje')).toBeInTheDocument();
    });

    it('avisa si fallan los proyectos de ahorro y sigue mostrando el resumen', () => {
      vi.mocked(useSavingProjects).mockReturnValue({
        savingProjects: [],
        loading: false,
        error: new Error('boom'),
      });

      render(<OverviewPage />);

      expect(screen.getByRole('alert')).toHaveTextContent(
        'No se pudieron cargar los proyectos de ahorro.'
      );
      expect(screen.queryByText(/No active savings projects/)).not.toBeInTheDocument();
      expect(screen.queryByText('Total Saved (Historical)')).not.toBeInTheDocument();
      expect(Column).toHaveBeenCalled();
      expect(screen.getByText('Spent 31€ of a total budget of 100€')).toBeInTheDocument();
    });
  });
});
