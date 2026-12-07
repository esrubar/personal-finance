import React, { useMemo, useState } from 'react';
import {
  Table,
  Tag,
  Typography,
  Space,
  Modal,
  Button,
  Popconfirm,
  Tooltip,
  message,
  Card,
  Row,
  Col,
  Alert,
} from 'antd';
import { EditOutlined, DeleteOutlined, PlusOutlined, TagOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import { useCategories } from '../hooks/useCategories';
import { useDeleteCategory } from '../hooks/useCategoryMutations';
import { categoriesForType } from '../models/category';
import type { Category } from '../models/category';
import CategoryForm from '../components/forms/CategoryForm';
import { enumField, textField, useUrlFilters } from '../hooks/useUrlFilters.ts';
import type { FilterValues } from '../hooks/useUrlFilters.ts';
import { toAntdPagination } from '../utils/tablePagination.ts';
import { matchesText } from '../utils/textSearch.ts';
import { FilterBar, SearchFilter, SegmentedFilter } from '../components/filters';

const { Title, Text } = Typography;

const categoryFilterSchema = {
  q: textField(),
  type: enumField(['all', 'income', 'expense'] as const, 'all'),
  calculable: enumField(['all', 'yes', 'no'] as const, 'all'),
  status: enumField(['all', 'enabled', 'disabled'] as const, 'all'),
};

type CategoryFilters = FilterValues<typeof categoryFilterSchema>;

const typeOptions: { label: string; value: CategoryFilters['type'] }[] = [
  { label: 'All', value: 'all' },
  { label: 'Income', value: 'income' },
  { label: 'Expense', value: 'expense' },
];

const calculableOptions: { label: string; value: CategoryFilters['calculable'] }[] = [
  { label: 'All', value: 'all' },
  { label: 'Calculable', value: 'yes' },
  { label: 'Not calculable', value: 'no' },
];

const statusOptions: { label: string; value: CategoryFilters['status'] }[] = [
  { label: 'All', value: 'all' },
  { label: 'Enabled', value: 'enabled' },
  { label: 'Disabled', value: 'disabled' },
];

/**
 * Filtra en el navegador: la lista es corta y se carga entera porque la usan otras pantallas.
 * Las desactivadas van al final; dentro de cada grupo se mantiene el orden de la API (por nombre).
 */
const filterCategories = (
  categories: Category[],
  { q, type, calculable, status }: CategoryFilters
) =>
  (type === 'all' ? categories : categoriesForType(categories, type))
    .filter(
      (c) =>
        matchesText(c.name, q) &&
        (calculable === 'all' || Boolean(c.isCalculable) === (calculable === 'yes')) &&
        (status === 'all' || (c.isEnabled !== false) === (status === 'enabled'))
    )
    .sort((a, b) => Number(a.isEnabled === false) - Number(b.isEnabled === false));

export const CategoriesPage: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const { categories, loading, error } = useCategories(refreshKey);
  const { deleteCategory } = useDeleteCategory();
  const { filters, page, limit, hasActiveFilters, setFilter, setPagination, clear } =
    useUrlFilters(categoryFilterSchema);
  const filteredCategories = useMemo(
    () => filterCategories(categories, filters),
    [categories, filters]
  );
  const navigate = useNavigate();

  const handleOpenCreate = () => {
    setEditingCategory(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (category: Category) => {
    setEditingCategory(category);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingCategory(null);
    setRefreshKey((prev) => prev + 1);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCategory(id);
      message.success('Categoría borrada');
      setRefreshKey((prev) => prev + 1);
    } catch (err) {
      // Si la categoría tiene movimientos, el backend explica por qué no se puede borrar
      message.error(err instanceof Error ? err.message : 'No se ha podido borrar la categoría');
    }
  };

  const columns: ColumnsType<Category> = [
    {
      title: 'Name',
      dataIndex: 'name',
      key: 'name',
      render: (text, record) => (
        <Text
          style={{
            ...styles.categoryName,
            ...(record.isEnabled === false ? styles.disabledText : {}),
          }}
        >
          {text}
        </Text>
      ),
    },
    {
      title: 'Type',
      dataIndex: 'type',
      key: 'type',
      width: 140,
      render: (type: string | undefined, record) => {
        // Las categorías antiguas pueden no tener tipo
        if (!type) return <Text type="secondary">—</Text>;
        const tagColor =
          record.isEnabled === false
            ? 'default'
            : type.toLowerCase() === 'income'
              ? 'green'
              : 'volcano';

        return (
          <Tag color={tagColor} style={styles.flatTag}>
            {type.toUpperCase()}
          </Tag>
        );
      },
    },
    {
      title: 'Calculable',
      dataIndex: 'isCalculable',
      key: 'isCalculable',
      width: 140,
      render: (isCalculable: boolean, record) => {
        const tagColor = record.isEnabled === false ? 'default' : isCalculable ? 'blue' : 'default';

        return (
          <Tag color={tagColor} style={styles.flatTag}>
            {isCalculable ? 'YES' : 'NO'}
          </Tag>
        );
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      align: 'right' as const,
      width: 120,
      render: (_, record) => (
        <Space size="small" onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Edit">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => handleOpenEdit(record)}
              style={record.isEnabled === false ? styles.disabledActionButton : styles.editButton}
            />
          </Tooltip>

          <Tooltip title="Delete">
            <Popconfirm
              title="Delete category?"
              description="Categories with transactions or budgets cannot be deleted."
              onConfirm={() => handleDelete(record._id!)}
              okText="Yes"
              cancelText="No"
              placement="topRight"
            >
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                style={record.isEnabled === false ? styles.disabledActionButton : undefined}
              />
            </Popconfirm>
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div style={styles.pageContainer}>
      {error && (
        <Alert
          title="Execution Error"
          description={error.message}
          type="error"
          showIcon
          closable
          style={styles.errorAlert}
        />
      )}

      {/* Synchronized Dashboard Header */}
      <Row justify="space-between" align="middle" gutter={[16, 16]} style={styles.headerRow}>
        <Col xs={24} lg={18}>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Categories
            </Title>
            <Text type="secondary">
              Configure transactional clusters, tracking types, and ledger inclusion rules
            </Text>
          </Space>
        </Col>
        <Col xs={24} lg={6} style={styles.headerActionCol}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            size="large"
            onClick={handleOpenCreate}
            block
          >
            New Category
          </Button>
        </Col>
      </Row>

      <FilterBar onClear={clear} hasActiveFilters={hasActiveFilters}>
        <SearchFilter
          placeholder="Search name"
          value={filters.q}
          onChange={(q) => setFilter('q', q)}
        />
        <SegmentedFilter
          ariaLabel="Type"
          options={typeOptions}
          value={filters.type}
          onChange={(type) => setFilter('type', type)}
        />
        <SegmentedFilter
          ariaLabel="Calculable"
          options={calculableOptions}
          value={filters.calculable}
          onChange={(calculable) => setFilter('calculable', calculable)}
        />
        <SegmentedFilter
          ariaLabel="Status"
          options={statusOptions}
          value={filters.status}
          onChange={(status) => setFilter('status', status)}
        />
      </FilterBar>

      {/* Main Content Table Wrapper */}
      <Card variant="borderless" style={styles.tableCard}>
        <Table
          dataSource={filteredCategories}
          columns={columns}
          rowKey="_id"
          loading={loading}
          pagination={toAntdPagination(
            { total: filteredCategories.length },
            page,
            limit,
            setPagination
          )}
          onRow={(record) => ({
            onClick: () => navigate(`/category-entries/${record._id}`),
            style: {
              ...styles.clickableRow,
              ...(record.isEnabled === false ? styles.disabledRow : {}),
            },
          })}
        />
      </Card>

      {/* Dynamic Creation/Edit Modal Wrapper */}
      <Modal
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        title={
          <Space style={styles.modalTitle}>
            <TagOutlined style={editingCategory ? styles.editIcon : styles.addIcon} />
            <span>
              {editingCategory ? 'Modify Category Properties' : 'Create Configuration Category'}
            </span>
          </Space>
        }
        destroyOnHidden
      >
        <CategoryForm initialData={editingCategory || undefined} onSuccess={handleCloseModal} />
      </Modal>
    </div>
  );
};

// --- Page Styles (Co-location) ---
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
  categoryName: {
    color: '#1f1f1f',
    fontWeight: 500,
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
  errorAlert: {
    marginBottom: '16px',
  },
  clickableRow: {
    cursor: 'pointer',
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
  disabledRow: {
    cursor: 'pointer',
    backgroundColor: '#fafafa',
    opacity: 0.6,
  },
  disabledText: {
    color: '#8c8c8c',
  },
  disabledActionButton: {
    color: '#bfbfbf',
  },
};
