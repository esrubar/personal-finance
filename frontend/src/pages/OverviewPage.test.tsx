import { act, fireEvent, render, screen } from '@testing-library/react';
import dayjs from 'dayjs';
import { Pie } from '@ant-design/charts';
import { OverviewPage } from './OverviewPage';
import { MonthlyEvolutionChart } from '../components/charts/MonthlyEvolutionChart';
import { useMensualStats } from '../hooks/useOverview';
import { useSavingProjects } from '../hooks/useSavingProjects';
import type { OverviewData } from '../models/overview';

vi.mock('../hooks/useOverview');
vi.mock('../hooks/useSavingProjects');
// Los gráficos no se pueden pintar en jsdom: se comprueban las opciones que reciben
vi.mock('@ant-design/charts', () => ({ Pie: vi.fn(() => null) }));
// El gráfico de evolución tiene sus propios tests: aquí solo se comprueba qué recibe
vi.mock('../components/charts/MonthlyEvolutionChart', () => ({
  MonthlyEvolutionChart: vi.fn(() => null),
}));

const overviewData: OverviewData = {
  stats: {
    income: 1500,
    expenses: 31,
    savings: 0,
    provisions: 0,
    spentFromSavings: 0,
    budget: 100,
  },
  evolution: [
    { month: 'Nov', type: 'expense', value: 20.456 },
    { month: 'Nov', type: 'income', value: 1500 },
  ],
  monthlyComparison: {
    comparison: [],
    spentByNames: [{ categoryName: 'Comida', spentAmount: 31 }],
  },
  spentFromSavingsDetail: [],
};

const propsOf = (chart: typeof Pie) => vi.mocked(chart).mock.lastCall![0];
const evolutionChartProps = () => vi.mocked(MonthlyEvolutionChart).mock.lastCall![0];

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

  it('pasa al gráfico de evolución los datos del año, el mes seleccionado y su alto', () => {
    render(<OverviewPage />);

    const today = dayjs();
    expect(evolutionChartProps()).toMatchObject({
      evolution: overviewData.evolution,
      year: today.year(),
      selectedMonth: today.month() + 1,
      height: 340,
    });
  });

  it('cambia la página al mes en el que se hace clic en el gráfico de evolución', () => {
    render(<OverviewPage />);

    act(() => evolutionChartProps().onSelectMonth(2));

    const february = dayjs().month(1);
    expect(
      screen.getByText(`Viewing data for ${february.format('MMMM YYYY')}`)
    ).toBeInTheDocument();
    expect(evolutionChartProps().selectedMonth).toBe(2);
    expect(useMensualStats).toHaveBeenLastCalledWith(2, february.year());
  });

  it('no usa opciones de la v1 en los gráficos', () => {
    render(<OverviewPage />);

    for (const option of V1_OPTIONS) expect(propsOf(Pie)).not.toHaveProperty(option);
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

    beforeEach(() => {
      vi.mocked(MonthlyEvolutionChart).mockClear();
      vi.mocked(Pie).mockClear();
    });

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
      expect(MonthlyEvolutionChart).not.toHaveBeenCalled();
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
      expect(MonthlyEvolutionChart).not.toHaveBeenCalled();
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
      expect(MonthlyEvolutionChart).toHaveBeenCalled();
      expect(screen.getByText('Spent 31€ of a total budget of 100€')).toBeInTheDocument();
    });
  });

  describe('ahorro, fondos para gastos y gasto desde ahorros', () => {
    const cardOf = (title: string) => screen.getByText(title).closest('.ant-card')!;

    beforeEach(() => {
      vi.mocked(useMensualStats).mockReturnValue({
        overviewData: {
          ...overviewData,
          stats: {
            income: 2000,
            expenses: 1000,
            savings: 300,
            provisions: 200,
            spentFromSavings: 900,
            budget: 0,
          },
          spentFromSavingsDetail: [
            { projectName: 'Amueblar casa', categoryName: 'Hogar', amount: 900 },
          ],
        },
        loading: false,
        error: null,
      });
    });

    it('agrupa gastos y lo apartado para gastos en el gasto total, con el desglose', () => {
      render(<OverviewPage />);

      const spending = cardOf('Total Spending');
      expect(spending).toHaveTextContent('1,200');
      expect(spending).toHaveTextContent('Expenses: 1,000€');
      expect(spending).toHaveTextContent('Set aside for bills: 200€');
      expect(cardOf('Savings This Month')).toHaveTextContent('300');
      expect(screen.queryByText('Spent from Savings')).not.toBeInTheDocument();
    });

    it('muestra el gasto desde ahorros como línea secundaria con el desglose en un tooltip', async () => {
      render(<OverviewPage />);

      const line = screen.getByText('Spent from savings: 900€');
      expect(cardOf('Savings This Month')).toContainElement(line);

      fireEvent.mouseEnter(line);
      expect(await screen.findByText('Amueblar casa · Hogar: 900€')).toBeInTheDocument();
    });

    it('no muestra la línea de gasto desde ahorros si ese mes no se ha gastado nada', () => {
      vi.mocked(useMensualStats).mockReturnValue({
        overviewData: {
          ...overviewData,
          stats: { ...overviewData.stats, savings: 300, spentFromSavings: 0 },
        },
        loading: false,
        error: null,
      });

      render(<OverviewPage />);

      expect(screen.queryByText(/Spent from savings/)).not.toBeInTheDocument();
    });

    it('el remanente resta lo apartado para gastos pero no el gasto desde ahorros', () => {
      render(<OverviewPage />);

      // 2000 - 1000 - 200 - 300
      expect(cardOf('Free Remainder')).toHaveTextContent('500');
    });

    it('separa los fondos para gastos del total ahorrado', () => {
      vi.mocked(useSavingProjects).mockReturnValue({
        savingProjects: [
          { _id: 'p1', name: 'Viaje', amount: 300, status: 'active', kind: 'saving' },
          { _id: 'p2', name: 'Antiguo', amount: 100, status: 'active' },
          { _id: 'p3', name: 'Fijos piso', amount: -40, status: 'active', kind: 'provision' },
          { _id: 'p4', name: 'Fondo viejo', amount: 0, status: 'completed', kind: 'provision' },
        ] as never,
        loading: false,
        error: null,
      });

      render(<OverviewPage />);

      expect(cardOf('Total Saved (Historical)')).toHaveTextContent('400');
      expect(screen.getByText('Bills Funds')).toBeInTheDocument();
      const fund = screen.getByText('Fijos piso').closest('li')!;
      expect(fund).toHaveTextContent('-40€');
      expect(screen.getByText('-40€')).toHaveStyle({ color: '#f5222d' });
      // Los fondos completados no se muestran
      expect(screen.queryByText('Fondo viejo')).not.toBeInTheDocument();
    });
  });
});
