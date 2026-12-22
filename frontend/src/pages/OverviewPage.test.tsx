import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import dayjs from 'dayjs';
import { OverviewPage } from './OverviewPage';
import { MonthlyEvolutionChart } from '../components/charts/MonthlyEvolutionChart';
import { useMensualStats } from '../hooks/useOverview';
import { useSavingProjects } from '../hooks/useSavingProjects';
import type { OverviewData } from '../models/overview';

vi.mock('../hooks/useOverview');
vi.mock('../hooks/useSavingProjects');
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
  previousStats: { income: 0, expenses: 0, savings: 0, provisions: 0 },
  savingsHistory: [],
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

const evolutionChartProps = () => vi.mocked(MonthlyEvolutionChart).mock.lastCall![0];

describe('OverviewPage', () => {
  // La página descarga el gráfico aparte: se espera a que esté para que salga en el primer render
  beforeAll(async () => {
    vi.mocked(useMensualStats).mockReturnValue({ overviewData, loading: false, error: null });
    vi.mocked(useSavingProjects).mockReturnValue({
      savingProjects: [],
      loading: false,
      error: null,
    });
    const { unmount } = render(<OverviewPage />);
    await waitFor(() => expect(MonthlyEvolutionChart).toHaveBeenCalled());
    unmount();
  });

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
    expect(screen.getByText(`Datos de ${february.format('MMMM [de] YYYY')}`)).toBeInTheDocument();
    expect(evolutionChartProps().selectedMonth).toBe(2);
    expect(useMensualStats).toHaveBeenLastCalledWith(2, february.year());
  });

  it('muestra el gasto de cada categoría frente a su presupuesto', () => {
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

    expect(screen.getByText('Gasto por categoría vs presupuesto')).toBeInTheDocument();
    expect(screen.getByText('Ocio').closest('li')).toHaveTextContent('120,00 € · Sin presupuesto');
    expect(screen.getByText('Comida').closest('li')).toHaveTextContent('31,00 € / 50,00 €');
    expect(screen.getByText(/Gastado 31,00 € de 100,00 €/)).toBeInTheDocument();
  });

  it('muestra la evolución del saldo ahorrado bajo el total ahorrado', () => {
    vi.mocked(useMensualStats).mockReturnValue({
      overviewData: {
        ...overviewData,
        savingsHistory: [
          { month: 'Nov', monthNumber: 11, year: 2026, balance: 200 },
          { month: 'Dic', monthNumber: 12, year: 2026, balance: 300 },
        ],
      },
      loading: false,
      error: null,
    });

    render(<OverviewPage />);

    const savingsCard = screen.getByText('Total ahorrado').closest('.ant-card')!;
    expect(savingsCard).toHaveTextContent('+100,00 € desde Nov 2026');
  });

  it('no muestra la evolución del ahorro si falla el resumen', () => {
    vi.mocked(useMensualStats).mockReturnValue({
      overviewData: {
        ...overviewData,
        savingsHistory: [
          { month: 'Nov', monthNumber: 11, year: 2026, balance: 200 },
          { month: 'Dic', monthNumber: 12, year: 2026, balance: 300 },
        ],
      },
      loading: false,
      error: new Error('boom'),
    });

    render(<OverviewPage />);

    expect(screen.queryByText(/desde Nov/)).not.toBeInTheDocument();
  });

  describe('comparación con el mes anterior', () => {
    const cardOf = (title: string) => screen.getByText(title).closest('.ant-card')!;
    const previousLabel = dayjs().subtract(1, 'month').format('MMMM');

    beforeEach(() => {
      vi.mocked(useMensualStats).mockReturnValue({
        overviewData: {
          ...overviewData,
          stats: {
            ...overviewData.stats,
            income: 2200,
            expenses: 900,
            provisions: 300,
            savings: 400,
          },
          previousStats: { income: 2000, expenses: 1000, provisions: 200, savings: 500 },
        },
        loading: false,
        error: null,
      });
    });

    it('muestra en cada tarjeta la variación frente al mes anterior', () => {
      render(<OverviewPage />);

      expect(cardOf('Ingresos del mes')).toHaveTextContent(`↑ 10% vs ${previousLabel}`);
      // Gasto total: 900 + 300 frente a 1000 + 200
      expect(cardOf('Gasto total')).toHaveTextContent(`= 0% vs ${previousLabel}`);
      expect(cardOf('Ahorro del mes')).toHaveTextContent(`↓ 20% vs ${previousLabel}`);
      expect(cardOf('Remanente libre')).not.toHaveTextContent('% vs');
    });

    it('pinta en verde lo que mejora y en rojo lo que empeora', () => {
      render(<OverviewPage />);

      expect(screen.getByText(`↑ 10% vs ${previousLabel}`)).toHaveStyle({ color: '#52c41a' });
      expect(screen.getByText(`↓ 20% vs ${previousLabel}`)).toHaveStyle({ color: '#f5222d' });
    });

    it('subir el gasto es malo', () => {
      vi.mocked(useMensualStats).mockReturnValue({
        overviewData: {
          ...overviewData,
          stats: { ...overviewData.stats, expenses: 1500, provisions: 0 },
          previousStats: { income: 0, expenses: 1000, provisions: 0, savings: 0 },
        },
        loading: false,
        error: null,
      });

      render(<OverviewPage />);

      expect(screen.getByText(`↑ 50% vs ${previousLabel}`)).toHaveStyle({ color: '#f5222d' });
    });

    it('no falla ni muestra variación si la respuesta no trae el mes anterior', () => {
      vi.mocked(useMensualStats).mockReturnValue({
        overviewData: { ...overviewData, previousStats: undefined } as never,
        loading: false,
        error: null,
      });

      render(<OverviewPage />);

      expect(screen.getByText('Ingresos del mes')).toBeInTheDocument();
      expect(screen.queryByText(/% vs /)).not.toBeInTheDocument();
    });

    it('no muestra variación si el mes anterior no tiene cifras', () => {
      vi.mocked(useMensualStats).mockReturnValue({
        overviewData: { ...overviewData, stats: { ...overviewData.stats, savings: 100 } },
        loading: false,
        error: null,
      });

      render(<OverviewPage />);

      expect(screen.queryByText(/% vs /)).not.toBeInTheDocument();
    });
  });

  describe('estados de carga y error', () => {
    const savingProjects = [{ _id: 'p1', name: 'Viaje', amount: 300, goal: 1000 }] as never;

    beforeEach(() => {
      vi.mocked(MonthlyEvolutionChart).mockClear();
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
      expect(screen.queryByText(/no tiene presupuesto|Sin presupuesto/)).not.toBeInTheDocument();
      expect(screen.queryByText(/No hay proyectos de ahorro/)).not.toBeInTheDocument();
      expect(MonthlyEvolutionChart).not.toHaveBeenCalled();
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
      expect(screen.queryByText(/No hay proyectos de ahorro/)).not.toBeInTheDocument();
      expect(screen.queryByText('Total ahorrado')).not.toBeInTheDocument();
      expect(MonthlyEvolutionChart).toHaveBeenCalled();
      expect(screen.getByText(/Gastado 31,00 € de 100,00 €/)).toBeInTheDocument();
    });
  });

  describe('descarga del gráfico de evolución', () => {
    const CHART_MODULE = '../components/charts/MonthlyEvolutionChart';
    const chartCard = () => screen.getByText('Evolución mensual').closest('.ant-card')!;

    // Vuelve a cargar la página, que es cuando empieza la descarga, con otra versión del gráfico
    const renderFreshPage = async (
      loadChart: () => Promise<object>,
      overviewError: Error | null = null
    ) => {
      vi.resetModules();
      vi.doMock(CHART_MODULE, loadChart);
      const overview = await import('../hooks/useOverview');
      const projects = await import('../hooks/useSavingProjects');
      vi.mocked(overview.useMensualStats).mockReturnValue({
        overviewData,
        loading: false,
        error: overviewError,
      });
      vi.mocked(projects.useSavingProjects).mockReturnValue({
        savingProjects: [],
        loading: false,
        error: null,
      });
      const { OverviewPage: FreshPage } = await import('./OverviewPage');
      render(<FreshPage />);
    };

    const pendingChart = () => {
      let finish = () => {};
      const downloaded = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const load = async () => {
        await downloaded;
        return { MonthlyEvolutionChart: () => <p>gráfico</p> };
      };
      return { load, finish: () => finish() };
    };

    afterEach(() => {
      vi.doUnmock(CHART_MODULE);
      vi.resetModules();
    });

    it('muestra las cifras antes que el gráfico, y el gráfico al terminar la descarga', async () => {
      const chart = pendingChart();
      await renderFreshPage(chart.load);

      expect(screen.getByText(/Gastado 31,00 € de 100,00 €/)).toBeInTheDocument();
      expect(chartCard().querySelector('.ant-skeleton')).not.toBeNull();
      expect(screen.queryByText('gráfico')).not.toBeInTheDocument();

      chart.finish();

      expect(await screen.findByText('gráfico')).toBeInTheDocument();
      expect(chartCard().querySelector('.ant-skeleton')).toBeNull();
    });

    it('si falla la descarga, avisa en su tarjeta y sigue mostrando las cifras', async () => {
      await renderFreshPage(() => Promise.reject(new Error('sin conexión')));

      const alert = await screen.findByRole('alert');
      expect(chartCard()).toContainElement(alert);
      expect(alert).toHaveTextContent('No se pudo cargar el gráfico.');
      expect(screen.getByText(/Gastado 31,00 € de 100,00 €/)).toBeInTheDocument();
    });

    it('si fallan los datos, no espera al gráfico para indicarlo', async () => {
      const chart = pendingChart();
      await renderFreshPage(chart.load, new Error('boom'));

      expect(chartCard()).toHaveTextContent('No disponible');
      expect(chartCard().querySelector('.ant-skeleton')).toBeNull();
      chart.finish();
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

      const spending = cardOf('Gasto total');
      expect(spending).toHaveTextContent('1.200,00 €');
      expect(spending).toHaveTextContent('Gastos: 1.000,00 €');
      expect(spending).toHaveTextContent('Apartado para facturas: 200,00 €');
      expect(cardOf('Ahorro del mes')).toHaveTextContent('300,00 €');
      expect(screen.queryByText('Gastado de ahorros')).not.toBeInTheDocument();
    });

    it('muestra el gasto desde ahorros como línea secundaria con el desglose en un tooltip', async () => {
      render(<OverviewPage />);

      const line = screen.getByText('Gastado de ahorros: 900,00 €');
      expect(cardOf('Ahorro del mes')).toContainElement(line);

      fireEvent.mouseEnter(line);
      expect(await screen.findByText('Amueblar casa · Hogar: 900,00 €')).toBeInTheDocument();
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

      expect(screen.queryByText(/Gastado de ahorros/)).not.toBeInTheDocument();
    });

    it('el remanente resta lo apartado para gastos pero no el gasto desde ahorros', () => {
      render(<OverviewPage />);

      // 2000 - 1000 - 200 - 300
      expect(cardOf('Remanente libre')).toHaveTextContent('500');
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

      expect(cardOf('Total ahorrado')).toHaveTextContent('400');
      expect(screen.getByText('Fondos para gastos')).toBeInTheDocument();
      const fund = screen.getByText('Fijos piso').closest('li')!;
      expect(fund).toHaveTextContent('-40,00 €');
      expect(screen.getByText('-40,00 €')).toHaveStyle({ color: '#f5222d' });
      // Los fondos completados no se muestran
      expect(screen.queryByText('Fondo viejo')).not.toBeInTheDocument();
    });
  });
});
