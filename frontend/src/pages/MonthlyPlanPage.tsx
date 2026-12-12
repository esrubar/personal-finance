import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  InputNumber,
  Row,
  Select,
  Table,
  Typography,
  Space,
  Tag,
  message,
  Popconfirm,
  Statistic,
} from 'antd';
import { CopyOutlined, SaveOutlined, DeleteOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';

import { useEnabledCategories } from '../hooks/useCategories';
import { useSavingProjects } from '../hooks/useSavingProjects';
import {
  useFetchPreviousPlanning,
  useMonthPlan,
  useSaveMonthPlan,
} from '../hooks/useMonthlyPlan.ts';
import { useMonthTotals } from '../hooks/useOverview.ts';
import type { MonthPlanLine } from '../models/monthlyPlan';
import { roundTo2 } from '../utils/numberUtils';
import { isProvision, savingProjectKindLabels } from '../utils/savingProjectKind';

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
  // Importe base del plan escrito a mano, solo para el mes en que se escribió
  const [salaryOverride, setSalaryOverride] = useState<{ period: string; value: number } | null>(
    null
  );

  const { categories } = useEnabledCategories();
  const { savingProjects } = useSavingProjects();

  const { fetchPreviousPlanning, loading: loadingPrevious } = useFetchPreviousPlanning();
  const {
    monthPlan,
    loading: loadingPlan,
    error: planError,
  } = useMonthPlan(month, year, planRefreshKey);
  const { saveMonthPlan, loading: isSaving } = useSaveMonthPlan();
  const { monthTotals } = useMonthTotals(month, year, planRefreshKey);

  // Cifras reales del mes, como en Overview
  const { income, expenses, savings, provisions } = monthTotals;
  // Lo apartado en fondos para gastos sale del sueldo como un gasto más
  const freeRemainder = income - expenses - provisions - savings;
  const provisionIds = new Set(savingProjects.filter(isProvision).map((p) => p._id));

  // El importe base del plan son los ingresos reales del mes, salvo que se haya cambiado a mano
  const period = `${month}/${year}`;
  const salary = salaryOverride?.period === period ? salaryOverride.value : income;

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

  const handleSavePlan = async () => {
    // Un plan vacío solo tiene sentido para borrar el que ya estaba guardado
    if (planItems.length === 0 && !hasSavedPlan) return message.warning('No items to save');
    if (planItems.some((item) => !item.targetId)) return message.error('Map all entries');

    const linesOf = (type: PlanItemType) => planItems.filter((item) => item.type === type);
    try {
      await saveMonthPlan(year, month, {
        budgets: linesOf('expense').map((i) => ({ categoryId: i.targetId, amount: i.amount })),
        savings: linesOf('saving').map((i) => ({ projectId: i.targetId, amount: i.amount })),
      });
      message.success(`Plan saved for ${month}/${year}!`);
      setPlanRefreshKey((key) => key + 1);
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Error saving plan');
    }
  };

  const getLastMonthPlanning = async () => {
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

    setPlanItems(toPlanItems(previousPlanning));
    message.info('Mes anterior cargado. Ajusta el mes y el año si hace falta.');
  };

  const addItem = (type: PlanItemType) => {
    setPlanItems([...planItems, { key: crypto.randomUUID(), type, targetId: '', amount: 0 }]);
  };

  const updateItem = <K extends keyof PlanItem>(key: string, field: K, value: PlanItem[K]) => {
    setPlanItems((prev) => prev.map((i) => (i.key === key ? { ...i, [field]: value } : i)));
  };

  const removeItem = (key: string) => setPlanItems((prev) => prev.filter((i) => i.key !== key));

  const totalAssigned = planItems.reduce((sum, i) => sum + i.amount, 0);
  const availableFunds = salary - totalAssigned;

  const columns = [
    {
      title: 'Type',
      dataIndex: 'type',
      width: 120,
      render: (type: PlanItemType, record: PlanItem) => {
        if (type === 'expense') return <Tag color="volcano">EXPENSE</Tag>;
        // Una aportación a un fondo para gastos no es ahorro
        if (provisionIds.has(record.targetId))
          return <Tag color="purple">{savingProjectKindLabels.provision.toUpperCase()}</Tag>;
        return <Tag color="green">SAVING</Tag>;
      },
    },
    {
      title: 'Category / Project',
      key: 'targetId',
      render: (_: unknown, record: PlanItem) => (
        <Select
          showSearch={{ optionFilterProp: 'label' }}
          style={{ width: '100%' }}
          size="large"
          placeholder="Select..."
          value={record.targetId || undefined}
          onChange={(val) => updateItem(record.key, 'targetId', val)}
          options={
            record.type === 'expense'
              ? categories?.map((c) => ({ value: c._id, label: c.name }))
              : savingProjects?.map((p) => ({
                  value: p._id,
                  label: isProvision(p)
                    ? `${p.name} (${savingProjectKindLabels.provision})`
                    : p.name,
                }))
          }
        />
      ),
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      width: 180,
      render: (val: number, record: PlanItem) => (
        <InputNumber
          style={{ width: '100%' }}
          min={0}
          size="large"
          suffix="€"
          value={val || undefined}
          onChange={(v) => updateItem(record.key, 'amount', v || 0)}
        />
      ),
    },
    {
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
            Monthly Budget Planner
          </Title>
        </Col>
        <Col xs={24} lg={8} style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            icon={<CopyOutlined />}
            size="large"
            onClick={getLastMonthPlanning}
            loading={loadingPrevious}
            block
          >
            Copy Last Month
          </Button>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} lg={16}>
          <Card variant="borderless">
            <Space size="middle" wrap style={{ width: '100%' }}>
              <Space.Compact>
                <Space.Addon>Salary</Space.Addon>
                <InputNumber
                  aria-label="Salary"
                  value={salary}
                  onChange={(v) => setSalaryOverride({ period, value: v || 0 })}
                  suffix="€"
                  style={{ minWidth: 155 }}
                />
              </Space.Compact>
              <Space.Compact>
                <Space.Addon>Month</Space.Addon>
                <InputNumber
                  aria-label="Month"
                  value={month}
                  onChange={(v) => setMonth(v || 1)}
                  style={{ minWidth: 140 }}
                />
              </Space.Compact>
              <Space.Compact>
                <Space.Addon>Year</Space.Addon>
                <InputNumber
                  aria-label="Year"
                  value={year}
                  onChange={(v) => setYear(v || 2026)}
                  style={{ minWidth: 150 }}
                />
              </Space.Compact>
            </Space>
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card variant="borderless">
            <Statistic
              title="Available Balance"
              value={roundTo2(availableFunds)}
              suffix="€"
              styles={{ content: { color: availableFunds < 0 ? '#ff4d4f' : '#52c41a' } }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {[
          { title: 'Income This Month', value: income, color: '#52c41a' },
          { title: 'Spent This Month', value: expenses, color: '#ff4d4f' },
          { title: 'Set Aside for Bills', value: provisions, color: '#fa8c16' },
          { title: 'Saved This Month', value: savings, color: '#1890ff' },
          {
            title: 'Free To Spend Or Save',
            value: freeRemainder,
            color: freeRemainder >= 0 ? '#722ed1' : '#f5222d',
          },
        ].map(({ title, value, color }) => (
          <Col key={title} xs={12} md={8} xl={{ flex: '20%' }}>
            <Card variant="borderless">
              <Statistic
                title={title}
                value={roundTo2(value)}
                suffix="€"
                styles={{ content: { color } }}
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
          title="Could not load the saved plan for this month"
        />
      )}
      {hasSavedPlan && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          title={`${month}/${year} already has a saved plan. Saving will replace it with this form.`}
        />
      )}

      <Card variant="borderless">
        <Space size="middle" wrap style={{ marginBottom: 20 }}>
          <Button type="primary" danger onClick={() => addItem('expense')}>
            Add Expense
          </Button>
          <Button
            type="primary"
            onClick={() => addItem('saving')}
            style={{ background: '#52c41a' }}
          >
            Add Saving
          </Button>
        </Space>

        <Table
          dataSource={planItems}
          columns={columns}
          pagination={false}
          rowKey="key"
          loading={loadingPlan}
        />

        <div style={{ marginTop: 24, textAlign: 'right' }}>
          <Popconfirm
            title={
              hasSavedPlan
                ? `Replace the saved plan for ${month}/${year}?`
                : 'Finalize and save this plan?'
            }
            onConfirm={handleSavePlan}
          >
            <Button type="primary" size="large" icon={<SaveOutlined />} loading={isSaving}>
              Finalize Planning
            </Button>
          </Popconfirm>
        </div>
      </Card>
    </div>
  );
};
