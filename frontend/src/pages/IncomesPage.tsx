import React, { useState } from 'react';
import dayjs from 'dayjs';
import {
  Button,
  Space,
  Modal,
  Popconfirm,
  message,
  Tag,
  Card,
  Row,
  Col,
  Typography,
  Alert,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, WalletOutlined } from '@ant-design/icons';
import type { Income } from '../models/income';
import { useDeleteIncome } from '../hooks/useIncomeMutations';
import { useIncomes } from '../hooks/useIncomes';
import { useCategories } from '../hooks/useCategories.ts';
import { useTags } from '../hooks/useTags';
import { TagList } from '../components/TagList';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { categoriesForType } from '../models/category.ts';
import { getColorForCategory } from '../utils/getCategoryColors.ts';
import { IncomeForm } from '../components/forms/IncomeForm.tsx';
import { AmountStatistic } from '../components/AmountStatistic';
import { formatAmount } from '../utils/numberUtils';
import type { FilteredIncomeParams, IncomeLinkedFilter } from '../models/filteredIncomeParams.ts';
import {
  enumField,
  monthField,
  multiField,
  textField,
  useUrlFilters,
} from '../hooks/useUrlFilters.ts';
import { toAntdPagination } from '../utils/tablePagination.ts';
import { getMonthNameCapitalized } from '../utils/dateUtils.ts';
import {
  CategoryFilter,
  FilterBar,
  MonthFilter,
  SearchFilter,
  SegmentedFilter,
  TagFilter,
} from '../components/filters';
import { fromApiDay } from '../utils/calendarDay.ts';

const { Title, Text } = Typography;

const incomeFilterSchema = {
  month: monthField(),
  category: multiField(),
  tag: multiField(),
  q: textField(),
  linked: enumField(['all', 'only', 'exclude'] as const, 'all'),
};

const linkedOptions: { label: string; value: IncomeLinkedFilter }[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Vinculados a un gasto', value: 'only' },
  { label: 'Sin vincular', value: 'exclude' },
];

export const IncomesPage: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { filters, page, limit, apiParams, hasActiveFilters, setFilter, setPagination, clear } =
    useUrlFilters(incomeFilterSchema);
  const { incomes, loading, error } = useIncomes(apiParams as FilteredIncomeParams, refreshKey);
  const { deleteIncome, loading: deleting } = useDeleteIncome();
  const { categories } = useCategories();
  // También al guardar: en el formulario se pueden crear tags
  const { tags } = useTags(refreshKey);

  // Mes del rango que ha aplicado el backend (por defecto, el mes actual)
  const usedMonth = incomes?.range ? dayjs(incomes.range.from).month() + 1 : undefined;

  const columns = [
    {
      title: 'Importe',
      dataIndex: 'amount',
      key: 'amount',
      width: 140,
      render: (amount: number) => (
        <Text strong style={styles.amountText}>
          {formatAmount(amount)}
        </Text>
      ),
    },
    {
      title: 'Descripción',
      dataIndex: 'description',
      key: 'description',
      render: (description: string | undefined, record: Income) => (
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
      width: 160,
      render: (name: string) => (
        <Tag color={getColorForCategory(name)} style={styles.flatTag}>
          {name}
        </Tag>
      ),
    },
    {
      title: 'Fecha',
      key: 'date',
      width: 130,
      render: (_: unknown, record: Income) => {
        // La fecha del movimiento es un día de calendario (00:00 UTC); la de alta, un instante
        const dateToShow = record.transactionDate
          ? fromApiDay(record.transactionDate).toDate()
          : record.auditable?.createdAt;
        return (
          <Text style={styles.dateText}>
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
      width: 120,
      render: (_: unknown, record: Income) => (
        <Space size="middle">
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingIncome(record);
              setIsModalOpen(true);
            }}
            style={styles.editButton}
          />
          <Popconfirm
            title="¿Borrar el ingreso?"
            description="Esta acción no se puede deshacer."
            onConfirm={async () => {
              try {
                await deleteIncome(record._id!);
                message.success('Ingreso borrado');
                setRefreshKey((prev) => prev + 1);
              } catch (err) {
                message.error(
                  err instanceof Error ? err.message : 'No se ha podido borrar el ingreso'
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

  const handleOpenModal = () => {
    setEditingIncome(null);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingIncome(null);
  };

  return (
    <div style={styles.pageContainer}>
      {error && (
        <Alert
          title="No se han podido cargar los ingresos"
          description={error.message}
          type="error"
          showIcon
          closable
          style={styles.errorAlert}
        />
      )}

      {/* Dashboard Common Header */}
      <Row justify="space-between" align="middle" gutter={[16, 16]} style={styles.headerRow}>
        <Col xs={24} lg={18}>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Ingresos
            </Title>
            <Text type="secondary">Consulta y gestiona tus ingresos</Text>
          </Space>
        </Col>
        <Col xs={24} lg={6} style={styles.headerActionCol}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            size="large"
            onClick={handleOpenModal}
            block
          >
            Añadir ingreso
          </Button>
        </Col>
      </Row>

      <FilterBar onClear={clear} hasActiveFilters={hasActiveFilters}>
        <MonthFilter value={filters.month} onChange={(month) => setFilter('month', month)} />
        <CategoryFilter
          categories={categoriesForType(categories, 'income')}
          value={filters.category}
          onChange={(category) => setFilter('category', category)}
        />
        <TagFilter tags={tags} value={filters.tag} onChange={(tag) => setFilter('tag', tag)} />
        <SearchFilter value={filters.q} onChange={(q) => setFilter('q', q)} />
        <SegmentedFilter
          ariaLabel="Vinculación a un gasto"
          options={linkedOptions}
          value={filters.linked}
          onChange={(linked) => setFilter('linked', linked)}
        />
      </FilterBar>

      <Row gutter={[16, 16]} style={styles.metricsRow}>
        <Col xs={24} md={12}>
          <Card variant="borderless" style={styles.metricsCard}>
            <AmountStatistic
              title={`Total del mes (${usedMonth ? getMonthNameCapitalized(usedMonth) : ''})`}
              value={incomes?.summary.periodTotal}
              styles={{ content: styles.metricPrimaryValue }}
            />
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card variant="borderless" style={styles.metricsCard}>
            <AmountStatistic
              title="Total filtrado"
              value={incomes?.summary.filteredTotal}
              styles={{ content: styles.metricSecondaryValue }}
            />
          </Card>
        </Col>
      </Row>

      {/* Income List Table */}
      <Card variant="borderless" style={styles.tableCard}>
        <ResponsiveTable<Income>
          columns={columns}
          mobile={{
            title: 'description',
            value: 'amount',
            meta: ['date', 'category'],
            actions: 'actions',
          }}
          dataSource={incomes?.data}
          loading={loading}
          rowKey="_id"
          pagination={toAntdPagination(incomes?.meta, page, limit, setPagination)}
        />
      </Card>

      {/* Unified Create/Edit Modal */}
      <Modal
        open={isModalOpen}
        onCancel={handleCloseModal}
        footer={null}
        title={
          <Space style={styles.modalTitle}>
            <WalletOutlined style={editingIncome ? styles.editIcon : styles.addIcon} />
            <span>{editingIncome ? 'Editar ingreso' : 'Añadir ingreso'}</span>
          </Space>
        }
        destroyOnHidden
      >
        <IncomeForm
          initialData={editingIncome || undefined}
          onSuccess={() => {
            handleCloseModal();
            setRefreshKey((prev) => prev + 1);
          }}
        />
      </Modal>
    </div>
  );
};

// --- Page Styles (Co-location aligned with Dashboard pattern) ---
const styles = {
  pageContainer: {
    padding: '16px 12px',
    background: '#f5f7fa',
    minHeight: '100vh',
  },
  headerRow: {
    marginBottom: '24px',
    width: '100%',
  },
  headerActionCol: {
    display: 'flex',
    justifyContent: 'flex-end',
  },
  title: {
    margin: 0,
  },
  tableCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
  },
  amountText: {
    color: '#1f1f1f',
  },
  flatTag: {
    margin: 0,
    borderRadius: '4px',
    fontWeight: 500,
  },
  dateText: {
    color: '#595959',
  },
  editButton: {
    color: '#1890ff',
  },
  metricsRow: {
    marginBottom: '16px',
  },
  metricsCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.01), 0 4px 8px rgba(0, 0, 0, 0.02)',
    borderRadius: '8px',
  },
  metricPrimaryValue: {
    color: '#1f1f1f',
    fontWeight: 700,
  },
  metricSecondaryValue: {
    color: '#595959',
    fontWeight: 600,
  },
  errorAlert: {
    marginBottom: '16px',
  },
  modalTitle: {
    fontSize: '16px',
  },
  addIcon: {
    color: '#52c41a',
  },
  editIcon: {
    color: '#1890ff',
  },
};
