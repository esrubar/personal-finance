import React, { useMemo, useState } from 'react';
import {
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
import {
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  TagOutlined,
  TagsOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { useCategories } from '../hooks/useCategories';
import { useDeleteCategory } from '../hooks/useCategoryMutations';
import { categoriesForType } from '../models/category';
import type { Category, CategoryType } from '../models/category';
import CategoryForm from '../components/forms/CategoryForm';
import { ConvertCategoryForm } from '../components/forms/ConvertCategoryForm';
import { enumField, textField, useUrlFilters } from '../hooks/useUrlFilters.ts';
import type { FilterValues } from '../hooks/useUrlFilters.ts';
import { toAntdPagination } from '../utils/tablePagination.ts';
import { categoryTypeLabels } from '../utils/categoryType.ts';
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
  { label: 'Todas', value: 'all' },
  { label: 'Ingresos', value: 'income' },
  { label: 'Gastos', value: 'expense' },
];

const calculableOptions: { label: string; value: CategoryFilters['calculable'] }[] = [
  { label: 'Todas', value: 'all' },
  { label: 'En los cálculos', value: 'yes' },
  { label: 'Fuera de los cálculos', value: 'no' },
];

const statusOptions: { label: string; value: CategoryFilters['status'] }[] = [
  { label: 'Todas', value: 'all' },
  { label: 'Activas', value: 'enabled' },
  { label: 'Desactivadas', value: 'disabled' },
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
  const [convertingCategory, setConvertingCategory] = useState<Category | null>(null);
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
      title: 'Nombre',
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
      title: 'Tipo',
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
            {(categoryTypeLabels[type.toLowerCase() as CategoryType] ?? type).toUpperCase()}
          </Tag>
        );
      },
    },
    {
      title: 'En los cálculos',
      dataIndex: 'isCalculable',
      key: 'isCalculable',
      width: 140,
      render: (isCalculable: boolean, record) => {
        const tagColor = record.isEnabled === false ? 'default' : isCalculable ? 'blue' : 'default';

        return (
          <Tag color={tagColor} style={styles.flatTag}>
            {isCalculable ? 'SÍ' : 'NO'}
          </Tag>
        );
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'right' as const,
      width: 160,
      render: (_, record) => (
        <Space size="small" onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Editar">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => handleOpenEdit(record)}
              style={record.isEnabled === false ? styles.disabledActionButton : styles.editButton}
            />
          </Tooltip>

          <Tooltip title="Convertir en tag">
            <Button
              type="text"
              aria-label={`Convertir ${record.name} en tag`}
              icon={<TagsOutlined />}
              onClick={() => setConvertingCategory(record)}
              style={record.isEnabled === false ? styles.disabledActionButton : undefined}
            />
          </Tooltip>

          <Tooltip title="Borrar">
            <Popconfirm
              title="¿Borrar la categoría?"
              description="No se pueden borrar las categorías con movimientos o presupuestos."
              onConfirm={() => handleDelete(record._id!)}
              okText="Sí"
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
          title="No se han podido cargar las categorías"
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
              Categorías
            </Title>
            <Text type="secondary">Organiza tus categorías de gastos e ingresos</Text>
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
            Añadir categoría
          </Button>
        </Col>
      </Row>

      <FilterBar onClear={clear} hasActiveFilters={hasActiveFilters}>
        <SearchFilter
          placeholder="Buscar por nombre"
          value={filters.q}
          onChange={(q) => setFilter('q', q)}
        />
        <SegmentedFilter
          ariaLabel="Tipo"
          options={typeOptions}
          value={filters.type}
          onChange={(type) => setFilter('type', type)}
        />
        <SegmentedFilter
          ariaLabel="Incluidas en los cálculos"
          options={calculableOptions}
          value={filters.calculable}
          onChange={(calculable) => setFilter('calculable', calculable)}
        />
        <SegmentedFilter
          ariaLabel="Estado"
          options={statusOptions}
          value={filters.status}
          onChange={(status) => setFilter('status', status)}
        />
      </FilterBar>

      {/* Main Content Table Wrapper */}
      <Card variant="borderless" style={styles.tableCard}>
        <ResponsiveTable
          dataSource={filteredCategories}
          columns={columns}
          mobile={{
            title: 'name',
            meta: ['type', { key: 'isCalculable', withLabel: true }],
            actions: 'actions',
          }}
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
            <span>{editingCategory ? 'Editar categoría' : 'Añadir categoría'}</span>
          </Space>
        }
        destroyOnHidden
      >
        <CategoryForm initialData={editingCategory || undefined} onSuccess={handleCloseModal} />
      </Modal>

      <Modal
        open={convertingCategory !== null}
        onCancel={() => setConvertingCategory(null)}
        footer={null}
        title={`Convertir «${convertingCategory?.name ?? ''}» en tag`}
        destroyOnHidden
      >
        {convertingCategory && (
          <ConvertCategoryForm
            category={convertingCategory}
            categories={categories}
            onSuccess={() => {
              setConvertingCategory(null);
              setRefreshKey((prev) => prev + 1);
            }}
          />
        )}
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
