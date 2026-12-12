import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import dayjs from 'dayjs';
import { MonthlyPlanPage } from './MonthlyPlanPage';
import { useEnabledCategories } from '../hooks/useCategories';
import { useSavingProjects } from '../hooks/useSavingProjects';
import {
  useFetchPreviousPlanning,
  useMonthPlan,
  usePlanHistory,
  useSaveMonthPlan,
} from '../hooks/useMonthlyPlan.ts';
import { useMonthTotals } from '../hooks/useOverview.ts';
import type { MonthPlanLine, PlanHistory } from '../models/monthlyPlan';
import type { MonthStats } from '../models/overview';

vi.mock('../hooks/useCategories');
vi.mock('../hooks/useSavingProjects');
vi.mock('../hooks/useMonthlyPlan.ts');
vi.mock('../hooks/useOverview.ts');

const idle = { loading: false, error: null };
const currentMonth = dayjs().month() + 1;
const currentYear = dayjs().year();

// Listas fijas: el hook real devuelve la misma referencia mientras no cambian los datos
const NO_PLAN: MonthPlanLine[] = [];
const SAVED_PLAN: MonthPlanLine[] = [
  { _id: 'b1', categoryId: 'c1', amount: 250 },
  { _id: 's1', projectId: 'p1', amount: 130 },
];

// Cifras reales del mes: sin plan quedan 900 - 300 - 100 - 50 = 450
const TOTALS: MonthStats = {
  income: 900,
  expenses: 300,
  savings: 100,
  provisions: 50,
  expensesByCategory: [{ categoryId: 'c1', amount: 200 }],
};

const NO_HISTORY: PlanHistory = { months: [], categories: [], projects: [] };
const HISTORY: PlanHistory = {
  months: [
    { month: 9, year: 2026 },
    { month: 10, year: 2026 },
    { month: 11, year: 2026 },
  ],
  categories: [
    {
      categoryId: 'c1',
      average: 57.3,
      months: [
        { planned: 250, spent: 51.9 },
        { planned: 250, spent: 60 },
        { planned: 250, spent: 60 },
      ],
    },
    // Con gasto y sin línea en el plan
    {
      categoryId: 'c2',
      average: 20,
      months: [
        { planned: null, spent: 0 },
        { planned: null, spent: 0 },
        { planned: null, spent: 60 },
      ],
    },
    // Categoría desactivada: no se puede añadir
    {
      categoryId: 'desactivada',
      average: 90,
      months: [
        { planned: null, spent: 90 },
        { planned: null, spent: 90 },
        { planned: null, spent: 90 },
      ],
    },
  ],
  projects: [{ projectId: 'p2', average: 179.5, monthCount: 4 }],
};

/** Texto de la cifra de una tarjeta `Statistic`, buscada por su título. */
const statistic = (title: string) =>
  screen
    .getByText(title)
    .closest('.ant-statistic')
    ?.querySelector('.ant-statistic-content')
    ?.textContent?.replace(/\u00a0/g, ' ');

/** Devuelve el plan guardado según el mes, como haría la API. */
const mockMonthPlans = (plans: Record<number, MonthPlanLine[]>) =>
  vi
    .mocked(useMonthPlan)
    .mockImplementation((month: number) => ({ monthPlan: plans[month] ?? NO_PLAN, ...idle }));

/** Pulsa guardar y acepta la confirmación. Busca por texto porque `getByRole` es lento aquí. */
const confirmSave = async () => {
  fireEvent.click(screen.getByText('Guardar plan'));
  fireEvent.click(await screen.findByText('OK'));
};

/** Copia el mes anterior con la opción indicada del desplegable. */
const copyPrevious = async (option = 'Con lo previsto') => {
  fireEvent.click(screen.getByText('Copiar el mes anterior'));
  fireEvent.click(await screen.findByText(option));
};

/** Copia el plan del mes anterior y lo guarda. */
const copyAndSave = async () => {
  render(<MonthlyPlanPage />);
  await copyPrevious();
  await screen.findByDisplayValue('300,00');
  await confirmSave();
};

describe('MonthlyPlanPage', () => {
  const saveMonthPlan = vi.fn();
  const fetchPreviousPlanning = vi.fn();
  const success = vi.spyOn(message, 'success');
  const error = vi.spyOn(message, 'error');
  const info = vi.spyOn(message, 'info');
  const warning = vi.spyOn(message, 'warning');

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    success.mockReset().mockReturnValue(undefined as never);
    error.mockReset().mockReturnValue(undefined as never);
    info.mockReset().mockReturnValue(undefined as never);
    warning.mockReset().mockReturnValue(undefined as never);
    saveMonthPlan.mockReset().mockResolvedValue([]);

    vi.mocked(useEnabledCategories).mockReturnValue({
      categories: [
        { _id: 'c1', name: 'Comida', type: 'expense', isEnabled: true },
        { _id: 'c2', name: 'Farmacia', type: 'expense', isEnabled: true },
      ],
      ...idle,
    } as unknown as ReturnType<typeof useEnabledCategories>);
    vi.mocked(useSavingProjects).mockReturnValue({
      savingProjects: [{ _id: 'p1', name: 'Japón' }],
      ...idle,
    } as unknown as ReturnType<typeof useSavingProjects>);
    vi.mocked(useSaveMonthPlan).mockReturnValue({ saveMonthPlan, ...idle });
    fetchPreviousPlanning.mockReset().mockResolvedValue([
      { categoryId: 'c1', amount: 300 },
      { projectId: 'p1', amount: 100 },
    ]);
    vi.mocked(useFetchPreviousPlanning).mockReturnValue({ fetchPreviousPlanning, ...idle });
    mockMonthPlans({});
    vi.mocked(usePlanHistory).mockReturnValue({ planHistory: NO_HISTORY, ...idle });
    vi.mocked(useMonthTotals).mockReturnValue({ monthTotals: TOTALS, ...idle });
  });

  it('guarda los presupuestos y las aportaciones en una sola llamada', async () => {
    await copyAndSave();

    await waitFor(() => expect(success).toHaveBeenCalled());
    expect(saveMonthPlan).toHaveBeenCalledTimes(1);
    expect(saveMonthPlan).toHaveBeenCalledWith(currentYear, currentMonth, {
      budgets: [{ categoryId: 'c1', amount: 300 }],
      savings: [{ projectId: 'p1', amount: 100 }],
    });
    expect(error).not.toHaveBeenCalled();
  });

  it('si falla muestra el mensaje del error', async () => {
    saveMonthPlan.mockRejectedValue(new Error('El proyecto de ahorro no existe'));

    await copyAndSave();

    await waitFor(() => expect(error).toHaveBeenCalledWith('El proyecto de ahorro no existe'));
    expect(success).not.toHaveBeenCalled();
  });

  it('al cargar la página no pide el plan del mes anterior', () => {
    render(<MonthlyPlanPage />);

    expect(fetchPreviousPlanning).not.toHaveBeenCalled();
  });

  it('al copiar el mes anterior lo pide, carga sus líneas y lo avisa', async () => {
    render(<MonthlyPlanPage />);

    await copyPrevious();

    expect(await screen.findByDisplayValue('300,00')).toBeInTheDocument();
    expect(fetchPreviousPlanning).toHaveBeenCalledTimes(1);
    expect(fetchPreviousPlanning).toHaveBeenCalledWith(currentYear, currentMonth);
    expect(screen.getByDisplayValue('100,00')).toBeInTheDocument();
    expect(info).toHaveBeenCalledWith(
      'Mes anterior cargado. Ajusta el mes y el año si hace falta.'
    );
    expect(warning).not.toHaveBeenCalled();
  });

  it('al copiar sin plan del mes anterior avisa y no cambia el formulario', async () => {
    fetchPreviousPlanning.mockResolvedValue([]);
    render(<MonthlyPlanPage />);

    await copyPrevious();

    await waitFor(() =>
      expect(warning).toHaveBeenCalledWith('No hay planificación del mes anterior')
    );
    expect(info).not.toHaveBeenCalled();
    expect(screen.queryByDisplayValue('300,00')).not.toBeInTheDocument();
  });

  it('si no se puede pedir el plan del mes anterior muestra un error', async () => {
    fetchPreviousPlanning.mockRejectedValue(new Error('Network Error'));
    render(<MonthlyPlanPage />);

    await copyPrevious();

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith('No se ha podido cargar el plan del mes anterior')
    );
    expect(info).not.toHaveBeenCalled();
  });

  it('si el mes no tiene plan, el formulario está vacío y sin aviso', () => {
    render(<MonthlyPlanPage />);

    expect(useMonthPlan).toHaveBeenCalledWith(currentMonth, currentYear, 0);
    expect(screen.queryByText(/ya tiene un plan guardado/)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('250,00')).not.toBeInTheDocument();
    expect(screen.getByText('Copiar el mes anterior')).toBeInTheDocument();
  });

  it('si el mes ya tiene plan, lo precarga y avisa de que se reemplaza', () => {
    mockMonthPlans({ [currentMonth]: SAVED_PLAN });

    render(<MonthlyPlanPage />);

    expect(screen.getByText(/ya tiene un plan guardado/)).toBeInTheDocument();
    expect(screen.getByDisplayValue('250,00')).toBeInTheDocument();
    expect(screen.getByDisplayValue('130,00')).toBeInTheDocument();
    expect(screen.getByText('Comida')).toBeInTheDocument();
    expect(screen.getByText('Japón')).toBeInTheDocument();
  });

  it('al cambiar de mes carga el plan de ese mes', () => {
    const otherMonth = currentMonth === 12 ? 11 : currentMonth + 1;
    mockMonthPlans({ [otherMonth]: SAVED_PLAN });
    render(<MonthlyPlanPage />);
    expect(screen.queryByDisplayValue('250,00')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: String(otherMonth) } });

    expect(useMonthPlan).toHaveBeenLastCalledWith(otherMonth, currentYear, 0);
    expect(screen.getByDisplayValue('250,00')).toBeInTheDocument();
    expect(screen.getByText(/ya tiene un plan guardado/)).toBeInTheDocument();
  });

  it('al guardar un mes con plan envía el formulario editado y vuelve a cargar el plan', async () => {
    mockMonthPlans({ [currentMonth]: SAVED_PLAN });
    render(<MonthlyPlanPage />);

    fireEvent.change(screen.getByDisplayValue('130,00'), { target: { value: '160' } });
    await confirmSave();

    await waitFor(() => expect(success).toHaveBeenCalled());
    expect(saveMonthPlan).toHaveBeenCalledWith(currentYear, currentMonth, {
      budgets: [{ categoryId: 'c1', amount: 250 }],
      savings: [{ projectId: 'p1', amount: 160 }],
    });
    expect(useMonthPlan).toHaveBeenLastCalledWith(currentMonth, currentYear, 1);
  });

  it('muestra las cifras reales del mes, sin input de salario ni tarjeta de saldo aparte', () => {
    render(<MonthlyPlanPage />);

    expect(useMonthTotals).toHaveBeenCalledWith(currentMonth, currentYear, 0);
    expect(statistic('Ingresos del mes')).toBe('900,00 €');
    expect(statistic('Gastos del mes')).toBe('300,00 €');
    expect(statistic('Apartado para facturas')).toBe('50,00 €');
    expect(statistic('Ahorro del mes')).toBe('100,00 €');
    // 900 - 300 - 50 - 100
    expect(statistic('Remanente libre')).toBe('450,00 €');
    expect(screen.queryByText('A repartir')).not.toBeInTheDocument();
    expect(screen.queryByText('Queda por repartir')).not.toBeInTheDocument();
  });

  it('Remanente libre baja al escribir en una línea y sube al borrarla, sin guardar', () => {
    render(<MonthlyPlanPage />);

    fireEvent.click(screen.getByText('Añadir ahorro'));
    const amount = document.querySelector('tr.ant-table-row .ant-input-number-input')!;
    fireEvent.change(amount, { target: { value: '130' } });
    expect(statistic('Remanente libre')).toBe('320,00 €');
    // Las cifras reales no cambian
    expect(statistic('Ahorro del mes')).toBe('100,00 €');

    fireEvent.change(amount, { target: { value: '500' } });
    expect(statistic('Remanente libre')).toBe('-50,00 €');
    expect(
      screen.getByText('Remanente libre').closest('.ant-statistic')?.querySelector('[style]')
    ).toHaveStyle({ color: '#f5222d' });

    fireEvent.click(document.querySelector('tr.ant-table-row .anticon-delete')!);
    expect(statistic('Remanente libre')).toBe('450,00 €');
    expect(saveMonthPlan).not.toHaveBeenCalled();
  });

  it('Remanente libre no descuenta dos veces lo ya gastado ni lo ya aportado por el plan', () => {
    mockMonthPlans({ [currentMonth]: SAVED_PLAN });
    vi.mocked(useMonthTotals).mockReturnValue({
      monthTotals: { ...TOTALS, savings: 130, provisions: 0 },
      ...idle,
    });

    render(<MonthlyPlanPage />);

    // 900 - 250 de Comida (200 ya gastados) - 100 de otros gastos - 130 de Japón
    expect(statistic('Remanente libre')).toBe('420,00 €');
  });

  it('si no se pueden cargar las cifras del mes no muestra un remanente falso', () => {
    vi.mocked(useMonthTotals).mockReturnValue({
      monthTotals: TOTALS,
      loading: false,
      error: new Error('Network Error'),
    });

    render(<MonthlyPlanPage />);

    expect(statistic('Remanente libre')).toBe('–');
  });

  it('después de guardar vuelve a pedir las cifras del mes', async () => {
    await copyAndSave();

    await waitFor(() => expect(success).toHaveBeenCalled());
    expect(useMonthTotals).toHaveBeenLastCalledWith(currentMonth, currentYear, 1);
  });

  it('marca como fondo para gastos las aportaciones a un proyecto de tipo provision', () => {
    vi.mocked(useSavingProjects).mockReturnValue({
      savingProjects: [
        { _id: 'p1', name: 'Japón', kind: 'saving' },
        { _id: 'p2', name: 'Fijos piso', kind: 'provision' },
      ],
      ...idle,
    } as unknown as ReturnType<typeof useSavingProjects>);
    mockMonthPlans({
      [currentMonth]: [
        { projectId: 'p1', amount: 100 },
        { projectId: 'p2', amount: 200 },
      ],
    });

    render(<MonthlyPlanPage />);

    const tags = [...document.querySelectorAll('tr.ant-table-row .ant-tag')].map(
      (tag) => tag.textContent
    );
    expect(tags).toEqual(['AHORRO', 'FONDO PARA GASTOS']);
    expect(screen.getByText('Fijos piso')).toBeInTheDocument();
  });

  describe('con histórico', () => {
    beforeEach(() => {
      vi.mocked(usePlanHistory).mockReturnValue({ planHistory: HISTORY, ...idle });
    });

    const rowTexts = () =>
      [...document.querySelectorAll('tr.ant-table-row')].map((row) =>
        row.textContent?.replace(/\u00a0/g, ' ')
      );

    it('muestra el último mes y la media en los gastos, y un guion en el ahorro', () => {
      mockMonthPlans({ [currentMonth]: SAVED_PLAN });
      render(<MonthlyPlanPage />);

      expect(screen.getAllByText('Noviembre (plan → real)')[0]).toBeInTheDocument();
      const [expense, saving] = rowTexts();
      expect(expense).toContain('250,00 € → 60,00 €');
      expect(expense).toContain('57,30 €');
      expect(saving).toContain('——');
    });

    it('"Usar" pone la media redondeada hacia arriba, sin guardar, y quita lo liberable', () => {
      mockMonthPlans({ [currentMonth]: SAVED_PLAN });
      render(<MonthlyPlanPage />);
      expect(screen.getByText(/Puedes liberar 192,00/)).toBeInTheDocument();

      fireEvent.click(screen.getByText(/^Usar 58/));

      expect(screen.getByDisplayValue('58,00')).toBeInTheDocument();
      expect(screen.queryByText(/^Usar/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Puedes liberar/)).not.toBeInTheDocument();
      expect(saveMonthPlan).not.toHaveBeenCalled();
    });

    it('al copiar con la media cambia los gastos y deja igual el ahorro', async () => {
      render(<MonthlyPlanPage />);

      await copyPrevious('Con la media real');

      expect(await screen.findByDisplayValue('58,00')).toBeInTheDocument();
      expect(screen.getByDisplayValue('100,00')).toBeInTheDocument();
      expect(screen.queryByDisplayValue('300,00')).not.toBeInTheDocument();
    });

    it('al copiar con la media, un gasto sin histórico conserva lo previsto', async () => {
      fetchPreviousPlanning.mockResolvedValue([{ categoryId: 'otra', amount: 75 }]);
      render(<MonthlyPlanPage />);

      await copyPrevious('Con la media real');

      expect(await screen.findByDisplayValue('75,00')).toBeInTheDocument();
    });

    it('lista los gastos sin planificar de categorías activas y los añade con su media', () => {
      mockMonthPlans({ [currentMonth]: SAVED_PLAN });
      render(<MonthlyPlanPage />);
      expect(screen.getAllByText(/\/mes$/)).toHaveLength(1);

      fireEvent.click(screen.getByText(/^Farmacia · 20,00/));

      expect(screen.getByDisplayValue('20,00')).toBeInTheDocument();
      expect(screen.queryByText('Gastos sin planificar')).not.toBeInTheDocument();
    });
  });

  describe('fondos para gastos', () => {
    const WARNING = 'La aportación no cubre la media de lo que se gasta desde este fondo';

    beforeEach(() => {
      vi.mocked(usePlanHistory).mockReturnValue({ planHistory: HISTORY, ...idle });
      vi.mocked(useSavingProjects).mockReturnValue({
        savingProjects: [
          { _id: 'p1', name: 'Japón', kind: 'saving', amount: 900 },
          { _id: 'p2', name: 'Fijos piso', kind: 'provision', amount: 320 },
        ],
        ...idle,
      } as unknown as ReturnType<typeof useSavingProjects>);
      const plan = [
        { projectId: 'p1', amount: 100 },
        { projectId: 'p2', amount: 150 },
      ];
      mockMonthPlans({ [currentMonth]: plan });
      fetchPreviousPlanning.mockResolvedValue(plan);
    });

    it('muestra la media y su periodo solo en el fondo', () => {
      render(<MonthlyPlanPage />);

      const [saving, provision] = [...document.querySelectorAll('tr.ant-table-row')].map((row) =>
        row.textContent?.replace(/\u00a0/g, ' ')
      );
      expect(provision).toContain('179,50 €4 meses');
      expect(saving).toContain('——');
    });

    it('avisa si la aportación no llega a la media y deja de avisar al usarla', async () => {
      render(<MonthlyPlanPage />);
      const average = screen.getByText(/^179,50/);
      expect(average).toHaveStyle({ color: '#f5222d' });
      fireEvent.mouseEnter(average.parentElement!);
      expect(await screen.findByText(WARNING)).toBeInTheDocument();

      fireEvent.click(screen.getByText(/^Usar 180/));

      expect(screen.getByDisplayValue('180,00')).toBeInTheDocument();
      expect(screen.getByText(/^179,50/)).not.toHaveStyle({ color: '#f5222d' });
      expect(saveMonthPlan).not.toHaveBeenCalled();
    });

    it('al copiar con la media cambia el fondo y deja igual el ahorro', async () => {
      render(<MonthlyPlanPage />);

      await copyPrevious('Con la media real');

      expect(await screen.findByDisplayValue('180,00')).toBeInTheDocument();
      expect(screen.getByDisplayValue('100,00')).toBeInTheDocument();
    });
  });

  it('si no se puede cargar el histórico avisa y el plan se puede editar', () => {
    mockMonthPlans({ [currentMonth]: SAVED_PLAN });
    vi.mocked(usePlanHistory).mockReturnValue({
      planHistory: NO_HISTORY,
      loading: false,
      error: new Error('Network Error'),
    });

    render(<MonthlyPlanPage />);

    expect(screen.getByText(/No se ha podido cargar lo gastado/)).toBeInTheDocument();
    expect(screen.getByDisplayValue('250,00')).toBeInTheDocument();
  });
});
