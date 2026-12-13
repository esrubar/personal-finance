import React, { useState } from 'react';
import dayjs from 'dayjs';
import {
  Button,
  message,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tag,
  Card,
  Row,
  Col,
  Typography,
  Alert,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useExpenses } from '../hooks/useExpenses';
import { useDeleteExpense } from '../hooks/useExpenseMutations';
import type { Expense } from '../models/expense';
import { getColorForCategory } from '../utils/getCategoryColors';
import { useCategories } from '../hooks/useCategories.ts';
import { useTags } from '../hooks/useTags';
import { TagList } from '../components/TagList';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { categoriesForType } from '../models/category.ts';
import type {
  ExpenseProjectFilter,
  FilteredExpenseParams,
} from '../models/filteredExpenseParams.ts';
import {
  enumField,
  monthField,
  multiField,
  textField,
  useUrlFilters,
} from '../hooks/useUrlFilters.ts';
import { toAntdPagination } from '../utils/tablePagination.ts';
import {
  CategoryFilter,
  FilterBar,
  MonthFilter,
  SearchFilter,
  SegmentedFilter,
  TagFilter,
} from '../components/filters';
import { getMonthNameCapitalized } from '../utils/dateUtils.ts';
import type { MinimalIncome } from '../models/income.ts';
import { ExpenseForm } from '../components/forms/ExpenseForm.tsx';
import { AmountStatistic } from '../components/AmountStatistic';
import { formatAmount } from '../utils/numberUtils';
import { fromApiDay } from '../utils/calendarDay.ts';

const { Title, Text } = Typography;

const expenseFilterSchema = {
  month: monthField(),
  category: multiField(),
  tag: multiField(),
  q: textField(),
  project: enumField(['all', 'only', 'exclude'] as const, 'all'),
};

const projectOptions: { label: string; value: ExpenseProjectFilter }[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Solo proyectos', value: 'only' },
  { label: 'Sin proyectos', value: 'exclude' },
];

export const ExpensesPage: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { deleteExpense, loading: deleting } = useDeleteExpense();
  const { filters, page, limit, apiParams, hasActiveFilters, setFilter, setPagination, clear } =
    useUrlFilters(expenseFilterSchema);

  const { expenses, loading, error } = useExpenses(apiParams as FilteredExpenseParams, refreshKey);
  const { categories } = useCategories();
  // También al guardar: en el formulario se pueden crear tags
  const { tags } = useTags(refreshKey);

  // Mes del rango que ha aplicado el backend (por defecto, el mes actual)
  const usedMonth = expenses?.range ? dayjs(expenses.range.from).month() + 1 : undefined;

  const columns = [
    {
      title: 'Importe',
      dataIndex: 'amount',
      key: 'amount',
      width: 150,
      render: (amount: number, record: Expense) => {
        const isDifferent = record.realAmount !== undefined && record.realAmount !== amount;

        if (isDifferent) {
          return (
            <Space size={4}>
              <Text strong style={styles.adjustedAmount}>
                {formatAmount(record.realAmount)}
              </Text>
              <Text style={styles.strikethroughAmount}>({formatAmount(amount)})</Text>
            </Space>
          );
        }

        return (
          <Text strong style={styles.standardAmount}>
            {formatAmount(amount)}
          </Text>
        );
      },
    },
    {
      title: 'Descripción',
      dataIndex: 'description',
      key: 'description',
      render: (description: string | undefined, record: Expense) => (
        <>
          {description}
          <TagList tags={record.tags} />
        </>
      ),
    },
    {
      title: 'Categoría',
      dataIndex: ['category', 'name'],
      key: 'category',
      width: 140,
      render: (name: string) => (
        <Tag color={getColorForCategory(name)} style={styles.flatTag}>
          {name}
        </Tag>
      ),
    },
    {
      title: 'Proyecto de ahorro',
      dataIndex: ['savingProject', 'name'],
      key: 'savingproject',
      width: 160,
      render: (name: string) =>
        name ? (
          <Tag color="purple" style={styles.flatTag}>
            {name}
          </Tag>
        ) : (
          <Text type="secondary">-</Text>
        ),
    },
    {
      title: 'Fecha',
      key: 'date',
      width: 120,
      render: (_: unknown, record: Expense) => {
        // La fecha del movimiento es un día de calendario (00:00 UTC); la de alta, un instante
        const dateToShow = record.transactionDate
          ? fromApiDay(record.transactionDate).toDate()
          : record.auditable?.createdAt;
        return (
          <Text>
            {new Date(dateToShow!).toLocaleDateString('es-ES', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })}
          </Text>
        );
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'right' as const,
      width: 110,
      render: (_: unknown, record: Expense) => (
        <Space size="small">
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingExpense(record);
              setIsModalOpen(true);
            }}
            style={styles.editButton}
          />
          <Popconfirm
            title="¿Borrar el gasto?"
            description="Esta acción no se puede deshacer."
            onConfirm={async () => {
              try {
                await deleteExpense(record._id!);
                message.success('Gasto borrado');
                setRefreshKey((prev) => prev + 1);
              } catch (err) {
                message.error(
                  err instanceof Error ? err.message : 'No se ha podido borrar el gasto'
                );
              }
            }}
            okText="Sí"
            cancelText="No"
            placement="topRight"
          >
            <Button type="text" danger loading={deleting} icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const expandedRowRender = (expense: Expense) => {
    if (!expense.incomes?.length) {
      return (
        <Text type="secondary" italic style={styles.nestedFallback}>
          No hay ingresos vinculados
        </Text>
      );
    }

    const incomeColumns = [
      {
        title: 'Importe',
        dataIndex: 'amount',
        key: 'amount',
        width: 140,
        render: (amount: number) => (
          <Text strong style={styles.nestedIncomeAmount}>
            {formatAmount(amount)}
          </Text>
        ),
      },
      {
        title: 'Descripción',
        dataIndex: 'description',
        key: 'description',
        render: (text: string) => <Text type="secondary">{text}</Text>,
      },
    ];

    return (
      <div style={styles.nestedTableWrapper}>
        <Table<MinimalIncome>
          columns={incomeColumns}
          dataSource={expense.incomes}
          pagination={false}
          rowKey="_id"
          size="small"
          bordered={false}
        />
      </div>
    );
  };

  /** En el móvil los ingresos vinculados van en la ficha del gasto, sin desplegar. */
  const linkedIncomes = ({ incomes }: Expense) =>
    !!incomes?.length && (
      <div style={styles.linkedIncomes}>
        <Text type="secondary">Ingresos vinculados</Text>
        {incomes.map((income) => (
          <div key={income._id} style={styles.linkedIncome}>
            <Text type="secondary">{income.description}</Text>
            <Text strong style={styles.nestedIncomeAmount}>
              {formatAmount(income.amount)}
            </Text>
          </div>
        ))}
      </div>
    );

  const handleOpenModal = () => {
    setEditingExpense(null);
    setIsModalOpen(true);
  };
  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingExpense(null);
    setRefreshKey((prev) => prev + 1);
  };

  return (
    <div style={styles.pageContainer}>
      {error && (
        <Alert
          title="No se han podido cargar los gastos"
          description={error.message}
          type="error"
          showIcon
          closable
          style={styles.errorAlert}
        />
      )}

      {/* Header Grid */}
      <Row justify="space-between" align="middle" style={styles.headerRow}>
        <Col>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Gastos
            </Title>
            <Text type="secondary">Consulta y gestiona tus gastos</Text>
          </Space>
        </Col>
        <Col>
          <Button type="primary" icon={<PlusOutlined />} size="large" onClick={handleOpenModal}>
            Añadir gasto
          </Button>
        </Col>
      </Row>

      <FilterBar onClear={clear} hasActiveFilters={hasActiveFilters}>
        <MonthFilter value={filters.month} onChange={(month) => setFilter('month', month)} />
        <CategoryFilter
          categories={categoriesForType(categories, 'expense')}
          value={filters.category}
          onChange={(category) => setFilter('category', category)}
        />
        <TagFilter tags={tags} value={filters.tag} onChange={(tag) => setFilter('tag', tag)} />
        <SearchFilter value={filters.q} onChange={(q) => setFilter('q', q)} />
        <SegmentedFilter
          ariaLabel="Proyecto de ahorro"
          options={projectOptions}
          value={filters.project}
          onChange={(project) => setFilter('project', project)}
        />
      </FilterBar>

      {/* Unified Metrics Row */}
      <Row gutter={[16, 16]} style={styles.metricsRow}>
        <Col xs={24} md={8}>
          <Card variant="borderless" style={styles.metricsCard}>
            <AmountStatistic
              title={`Total del mes (${usedMonth ? getMonthNameCapitalized(usedMonth) : ''})`}
              value={expenses?.summary.periodTotal}
              styles={{ content: styles.metricPrimaryValue }}
            />
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card variant="borderless" style={styles.metricsCard}>
            <AmountStatistic
              title="Total filtrado"
              value={expenses?.summary.filteredTotal}
              styles={{ content: styles.metricSecondaryValue }}
            />
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card variant="borderless" style={{ ...styles.metricsCard, ...styles.projectCardAccent }}>
            <AmountStatistic
              title="Gastado de proyectos de ahorro"
              value={expenses?.summary.projectTotal}
              styles={{ content: styles.metricProjectValue }}
            />
          </Card>
        </Col>
      </Row>

      {/* Main Content Table */}
      <Card variant="borderless" style={styles.tableCard}>
        <ResponsiveTable<Expense>
          columns={columns}
          mobile={{
            title: 'description',
            value: 'amount',
            meta: [
              'date',
              'category',
              { key: 'savingproject', when: (record) => !!record.savingProject },
            ],
            actions: 'actions',
            details: linkedIncomes,
          }}
          dataSource={expenses?.data}
          loading={loading}
          pagination={toAntdPagination(expenses?.meta, page, limit, setPagination)}
          rowKey="_id"
          expandable={{
            expandedRowRender,
            rowExpandable: (record: Expense) => !!record.incomes?.length,
          }}
        />
      </Card>

      <Modal
        open={isModalOpen}
        onCancel={handleCloseModal}
        footer={null}
        title={editingExpense ? 'Editar gasto' : 'Añadir gasto'}
        destroyOnHidden
      >
        <ExpenseForm initialData={editingExpense || undefined} onSuccess={handleCloseModal} />
      </Modal>
    </div>
  );
};

// --- Page Styles (Co-location) ---
const styles = {
  pageContainer: {
    padding: '24px',
    background: '#f5f7fa',
    minHeight: '100vh',
  },
  headerRow: {
    marginBottom: '24px',
  },
  title: {
    margin: 0,
  },
  metricsRow: {
    marginBottom: '24px',
  },
  metricsCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.01), 0 4px 8px rgba(0, 0, 0, 0.02)',
    borderRadius: '8px',
  },
  projectCardAccent: {
    borderLeft: '4px solid #722ed1',
  },
  metricPrimaryValue: {
    color: '#1f1f1f',
    fontWeight: 700,
  },
  metricSecondaryValue: {
    color: '#595959',
    fontWeight: 600,
  },
  metricProjectValue: {
    color: '#722ed1',
    fontWeight: 700,
  },
  tableCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
  },
  standardAmount: {
    color: '#141414',
  },
  adjustedAmount: {
    color: '#ff4d4f',
  },
  strikethroughAmount: {
    textDecoration: 'line-through',
    color: '#bfbfbf',
    fontSize: '12px',
  },
  flatTag: {
    margin: 0,
    fontWeight: 600,
    fontSize: '11px',
    borderRadius: '4px',
  },
  editButton: {
    color: '#1890ff',
  },
  nestedTableWrapper: {
    padding: '8px 16px',
    background: '#fafafa',
    borderRadius: '6px',
  },
  linkedIncomes: {
    padding: '8px 12px',
    background: '#fafafa',
    borderRadius: '6px',
    fontSize: '13px',
  },
  linkedIncome: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: '12px',
  },
  nestedFallback: {
    paddingLeft: '16px',
    display: 'block',
  },
  nestedIncomeAmount: {
    color: '#52c41a',
  },
  errorAlert: {
    marginBottom: '16px',
  },
};
