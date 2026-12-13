import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Dropdown,
  InputNumber,
  Row,
  Select,
  Typography,
  Space,
  Tag,
  message,
  Popconfirm,
} from 'antd';
import { CopyOutlined, DownOutlined, SaveOutlined, DeleteOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';

import { ResponsiveTable } from '../components/ResponsiveTable';
import { useEnabledCategories } from '../hooks/useCategories';
import { useSavingProjects } from '../hooks/useSavingProjects';
import {
  useFetchPreviousPlanning,
  useMonthPlan,
  usePlanHistory,
  useSaveMonthPlan,
} from '../hooks/useMonthlyPlan.ts';
import { useMonthTotals } from '../hooks/useOverview.ts';
import type { MonthPlanLine, SaveMonthPlan } from '../models/monthlyPlan';
import { AmountStatistic } from '../components/AmountStatistic';
import { isProvision, savingProjectKindLabels } from '../utils/savingProjectKind';
import { monthlyPlanRemainder } from '../utils/monthlyPlanRemainder';
import { getMonthNameCapitalized } from '../utils/dateUtils';
import { formatAmount } from '../utils/numberUtils';
import {
  isContributionShort,
  releasableAmount,
  suggestedAmount,
  unplannedCategories,
} from '../utils/planHistory';
import { AverageCell, LastMonthCell } from '../components/monthlyPlan/PlanHistoryCells';
import { UnplannedExpenses } from '../components/monthlyPlan/UnplannedExpenses';
import { AmountInput } from '../components/AmountInput';

const { Title } = Typography;

type PlanItemType = 'expense' | 'saving';

/** Fila del formulario: un presupuesto (`expense`) o una aportación (`saving`). */
interface PlanItem {
  key: string;
  type: PlanItemType;
  targetId: string;
  amount: number;
}

/** Convierte las líneas de un plan guardado en filas del formulario. */
const toPlanItems = (lines: MonthPlanLine[]): PlanItem[] =>
  lines.map((line) => ({
    key: crypto.randomUUID(),
    type: line.categoryId ? 'expense' : 'saving',
    targetId: line.categoryId || line.projectId || '',
    amount: line.amount || 0,
  }));

export const MonthlyPlanPage = () => {
  const [month, setMonth] = useState<number>(dayjs().month() + 1);
  const [year, setYear] = useState<number>(dayjs().year());
  const [planItems, setPlanItems] = useState<PlanItem[]>([]);
  const [planRefreshKey, setPlanRefreshKey] = useState(0);

  const { categories } = useEnabledCategories();
  const { savingProjects } = useSavingProjects();

  const { fetchPreviousPlanning, loading: loadingPrevious } = useFetchPreviousPlanning();
  const {
    monthPlan,
    loading: loadingPlan,
    error: planError,
  } = useMonthPlan(month, year, planRefreshKey);
  const { saveMonthPlan, loading: isSaving } = useSaveMonthPlan();
  const {
    monthTotals,
    loading: loadingTotals,
    error: totalsError,
  } = useMonthTotals(month, year, planRefreshKey);

  const { planHistory, error: historyError } = usePlanHistory(month, year, planRefreshKey);
  const historyByCategory = new Map(planHistory.categories.map((c) => [c.categoryId, c]));
  const historyByProject = new Map(planHistory.projects.map((p) => [p.projectId, p]));
  const lastHistoryMonth = planHistory.months[planHistory.months.length - 1];

  // Cifras reales del mes, como en Overview
  const { income, expenses, savings, provisions } = monthTotals;
  const provisionIds = new Set(savingProjects.filter(isProvision).map((p) => p._id));

  const hasSavedPlan = !loadingPlan && monthPlan.length > 0;

  // Al abrir la página, cambiar de mes o guardar, el formulario muestra el plan guardado del mes
  // (vacío si no tiene). Se hace en el render al cambiar el plan cargado, no en un efecto.
  // Empieza en `null` para que el primer render también cargue el plan si ya está disponible
  const [loadedPlan, setLoadedPlan] = useState<{
    monthPlan: MonthPlanLine[];
    loadingPlan: boolean;
  } | null>(null);
  if (loadedPlan?.monthPlan !== monthPlan || loadedPlan.loadingPlan !== loadingPlan) {
    setLoadedPlan({ monthPlan, loadingPlan });
    if (!loadingPlan) setPlanItems(toPlanItems(monthPlan));
  }

  const linesOf = (type: PlanItemType) => planItems.filter((item) => item.type === type);
  const draftPlan: SaveMonthPlan = {
    budgets: linesOf('expense').map((i) => ({ categoryId: i.targetId, amount: i.amount })),
    savings: linesOf('saving').map((i) => ({ projectId: i.targetId, amount: i.amount })),
  };
  // Se recalcula al editar las líneas, para no repartir más de lo que hay
  const freeRemainder = monthlyPlanRemainder(monthTotals, monthPlan, draftPlan);

  const releasable = releasableAmount(draftPlan.budgets, historyByCategory);
  // Solo las categorías activas: las demás no se pueden elegir en una línea
  const categoryNames = new Map(categories.map((c) => [c._id, c.name]));
  const unplanned = loadingPlan
    ? []
    : unplannedCategories(draftPlan.budgets, planHistory.categories).flatMap((c) => {
        const name = categoryNames.get(c.categoryId);
        return name === undefined ? [] : [{ ...c, name }];
      });

  const handleSavePlan = async () => {
    // Un plan vacío solo tiene sentido para borrar el que ya estaba guardado
    if (planItems.length === 0 && !hasSavedPlan) return message.warning('El plan está vacío');
    if (planItems.some((item) => !item.targetId))
      return message.error('Elige la categoría o el proyecto de cada línea');

    try {
      await saveMonthPlan(year, month, draftPlan);
      message.success(`Plan de ${month}/${year} guardado`);
      setPlanRefreshKey((key) => key + 1);
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'No se ha podido guardar el plan');
    }
  };

  /** Copia el mes anterior; con `useAverage`, los gastos y fondos con histórico llevan su media real. */
  const getLastMonthPlanning = async (useAverage: boolean) => {
    // Se pide al pulsar el botón: casi nunca se usa y no hace falta al cargar la página
    let previousPlanning: MonthPlanLine[];
    try {
      previousPlanning = await fetchPreviousPlanning(year, month);
    } catch {
      message.error('No se ha podido cargar el plan del mes anterior');
      return;
    }

    if (previousPlanning.length === 0) {
      message.warning('No hay planificación del mes anterior');
      return;
    }

    const items = toPlanItems(previousPlanning);
    setPlanItems(
      useAverage
        ? items.map((item) => {
            const history =
              historyByCategory.get(item.targetId) ?? historyByProject.get(item.targetId);
            return history ? { ...item, amount: suggestedAmount(history) } : item;
          })
        : items
    );
    message.info(
      useAverage
        ? 'Mes anterior cargado con la media real. Revisa los importes.'
        : 'Mes anterior cargado. Ajusta el mes y el año si hace falta.'
    );
  };

  const addItem = (type: PlanItemType, targetId = '', amount = 0) => {
    setPlanItems((prev) => [...prev, { key: crypto.randomUUID(), type, targetId, amount }]);
  };

  const updateItem = <K extends keyof PlanItem>(key: string, field: K, value: PlanItem[K]) => {
    setPlanItems((prev) => prev.map((i) => (i.key === key ? { ...i, [field]: value } : i)));
  };

  const removeItem = (key: string) => setPlanItems((prev) => prev.filter((i) => i.key !== key));

  const columns = [
    {
      title: 'Tipo',
      dataIndex: 'type',
      width: 170,
      render: (type: PlanItemType, record: PlanItem) => {
        if (type === 'expense') return <Tag color="volcano">GASTO</Tag>;
        // Una aportación a un fondo para gastos no es ahorro
        if (provisionIds.has(record.targetId))
          return <Tag color="purple">{savingProjectKindLabels.provision.toUpperCase()}</Tag>;
        return <Tag color="green">AHORRO</Tag>;
      },
    },
    {
      title: 'Categoría / Proyecto',
      key: 'targetId',
      render: (_: unknown, record: PlanItem) => (
        <Select
          showSearch={{ optionFilterProp: 'label' }}
          style={{ width: '100%' }}
          size="large"
          placeholder="Selecciona..."
          value={record.targetId || undefined}
          onChange={(val) => updateItem(record.key, 'targetId', val)}
          options={(record.type === 'expense' ? categories : savingProjects)?.map((t) => ({
            value: t._id,
            label: t.name,
          }))}
        />
      ),
    },
    {
      title: 'Importe',
      dataIndex: 'amount',
      width: 180,
      render: (val: number, record: PlanItem) => (
        <AmountInput
          style={{ width: '100%' }}
          min={0}
          size="large"
          value={val || undefined}
          onChange={(v) => updateItem(record.key, 'amount', v || 0)}
        />
      ),
    },
    {
      title: lastHistoryMonth
        ? `${getMonthNameCapitalized(lastHistoryMonth.month)} (plan → real)`
        : 'Último mes (plan → real)',
      key: 'lastMonth',
      width: 220,
      render: (_: unknown, record: PlanItem) => (
        <LastMonthCell
          category={historyByCategory.get(record.targetId)}
          months={planHistory.months}
        />
      ),
    },
    {
      title: 'Media gastada',
      key: 'average',
      width: 210,
      render: (_: unknown, record: PlanItem) => {
        const project = historyByProject.get(record.targetId);
        return (
          <AverageCell
            history={project ?? historyByCategory.get(record.targetId)}
            monthCount={project?.monthCount ?? planHistory.months.length}
            amount={record.amount}
            warning={
              project && isContributionShort(record.amount, project)
                ? 'La aportación no cubre la media de lo que se gasta desde este fondo'
                : undefined
            }
            onUse={(amount) => updateItem(record.key, 'amount', amount)}
          />
        );
      },
    },
    {
      key: 'actions',
      width: 60,
      render: (_: unknown, record: PlanItem) => (
        <Button
          danger
          type="text"
          icon={<DeleteOutlined />}
          onClick={() => removeItem(record.key)}
        />
      ),
    },
  ];

  return (
    <div style={{ padding: '16px 12px', background: '#f5f7fa', minHeight: '100vh' }}>
      <Row justify="space-between" align="middle" gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} lg={16}>
          <Title level={2} style={{ margin: 0 }}>
            Plan mensual
          </Title>
        </Col>
        <Col xs={24} lg={8} style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                { key: 'planned', label: 'Con lo previsto' },
                {
                  key: 'average',
                  label: 'Con la media real',
                  disabled: planHistory.categories.length + planHistory.projects.length === 0,
                },
              ],
              onClick: ({ key }) => getLastMonthPlanning(key === 'average'),
            }}
          >
            <Button icon={<CopyOutlined />} size="large" loading={loadingPrevious} block>
              Copiar el mes anterior <DownOutlined />
            </Button>
          </Dropdown>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col span={24}>
          <Card variant="borderless">
            <Space size="middle" wrap style={{ width: '100%' }}>
              <Space.Compact>
                <Space.Addon>Mes</Space.Addon>
                <InputNumber
                  aria-label="Mes"
                  value={month}
                  onChange={(v) => setMonth(v || 1)}
                  style={{ minWidth: 140 }}
                />
              </Space.Compact>
              <Space.Compact>
                <Space.Addon>Año</Space.Addon>
                <InputNumber
                  aria-label="Año"
                  value={year}
                  onChange={(v) => setYear(v || 2026)}
                  style={{ minWidth: 150 }}
                />
              </Space.Compact>
            </Space>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {[
          { title: 'Ingresos del mes', value: income, color: '#52c41a' },
          { title: 'Gastos del mes', value: expenses, color: '#ff4d4f' },
          { title: 'Apartado para facturas', value: provisions, color: '#fa8c16' },
          { title: 'Ahorro del mes', value: savings, color: '#1890ff' },
          {
            title: 'Remanente libre',
            value: freeRemainder,
            color: freeRemainder >= 0 ? '#722ed1' : '#f5222d',
            // Sin el plan y las cifras del mismo mes el resultado sería falso
            loading: loadingPlan || loadingTotals,
            unavailable: Boolean(planError || totalsError),
          },
        ].map(({ title, value, color, ...status }) => (
          <Col key={title} xs={12} md={8} xl={{ flex: '20%' }}>
            <Card variant="borderless">
              <AmountStatistic
                title={title}
                value={value}
                styles={{ content: { color } }}
                {...status}
              />
            </Card>
          </Col>
        ))}
      </Row>

      {planError && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          title="No se ha podido cargar el plan guardado de este mes"
        />
      )}
      {hasSavedPlan && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          title={`${month}/${year} ya tiene un plan guardado. Si guardas, se sustituirá por este.`}
        />
      )}

      {historyError && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          title="No se ha podido cargar lo gastado los últimos meses. Puedes editar el plan igualmente."
        />
      )}
      {releasable > 0 && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title={`Puedes liberar ${formatAmount(releasable)} ajustando a la media las categorías en las que siempre gastas menos de lo previsto (en azul).`}
        />
      )}
      <UnplannedExpenses
        categories={unplanned}
        onAdd={(categoryId, amount) => addItem('expense', categoryId, amount)}
      />

      <Card variant="borderless">
        <Space size="middle" wrap style={{ marginBottom: 20 }}>
          <Button type="primary" danger onClick={() => addItem('expense')}>
            Añadir gasto
          </Button>
          <Button
            type="primary"
            onClick={() => addItem('saving')}
            style={{ background: '#52c41a' }}
          >
            Añadir ahorro
          </Button>
        </Space>

        <ResponsiveTable
          dataSource={planItems}
          columns={columns}
          mobile={{
            title: 'type',
            value: 'actions',
            fields: [
              { key: 'targetId', hideLabel: true },
              { key: 'amount', hideLabel: true },
              { key: 'lastMonth', half: true },
              { key: 'average', half: true },
            ],
          }}
          pagination={false}
          rowKey="key"
          loading={loadingPlan}
          scroll={{ x: 1050 }}
        />

        <div style={{ marginTop: 24, textAlign: 'right' }}>
          <Popconfirm
            title={
              hasSavedPlan
                ? `¿Sustituir el plan guardado de ${month}/${year}?`
                : '¿Guardar este plan?'
            }
            onConfirm={handleSavePlan}
          >
            <Button type="primary" size="large" icon={<SaveOutlined />} loading={isSaving}>
              Guardar plan
            </Button>
          </Popconfirm>
        </div>
      </Card>
    </div>
  );
};
