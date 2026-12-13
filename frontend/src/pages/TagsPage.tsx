import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  message,
  Modal,
  Popconfirm,
  Row,
  Space,
  Tag as AntTag,
  Tooltip,
  Typography,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { Link } from 'react-router-dom';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { FilterBar, SearchFilter, SegmentedFilter } from '../components/filters';
import { TagForm } from '../components/forms/TagForm';
import { useDeleteTag } from '../hooks/useTagMutations';
import { useTags } from '../hooks/useTags';
import { enumField, textField, useUrlFilters } from '../hooks/useUrlFilters';
import type { FilterValues } from '../hooks/useUrlFilters';
import type { Tag } from '../models/tag';
import { toAntdPagination } from '../utils/tablePagination';
import { matchesText } from '../utils/textSearch';
import { getErrorMessage } from '../utils/toError';

const { Title, Text } = Typography;

const tagFilterSchema = {
  q: textField(),
  status: enumField(['all', 'enabled', 'disabled'] as const, 'all'),
};

type TagFilters = FilterValues<typeof tagFilterSchema>;

const statusOptions: { label: string; value: TagFilters['status'] }[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Activos', value: 'enabled' },
  { label: 'Desactivados', value: 'disabled' },
];

/**
 * Filtra en el navegador, porque la lista es corta. Los desactivados van al final; dentro de cada
 * grupo se mantiene el orden de la API (por nombre).
 */
const filterTags = (tags: Tag[], { q, status }: TagFilters) =>
  tags
    .filter(
      (tag) =>
        matchesText(tag.name, q) && (status === 'all' || tag.isEnabled === (status === 'enabled'))
    )
    .sort((a, b) => Number(b.isEnabled) - Number(a.isEnabled));

export const TagsPage: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const { tags, loading, error } = useTags(refreshKey);
  const { deleteTag } = useDeleteTag();
  const { filters, page, limit, hasActiveFilters, setFilter, setPagination, clear } =
    useUrlFilters(tagFilterSchema);
  const filteredTags = useMemo(() => filterTags(tags, filters), [tags, filters]);

  const openModal = (tag: Tag | null) => {
    setEditingTag(tag);
    setIsModalOpen(true);
  };

  const handleSaved = () => {
    setIsModalOpen(false);
    setRefreshKey((prev) => prev + 1);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTag(id);
      message.success('Tag borrado');
      setRefreshKey((prev) => prev + 1);
    } catch (err) {
      // Si el tag tiene movimientos, el backend explica por qué no se puede borrar
      message.error(getErrorMessage(err, 'No se ha podido borrar el tag'));
    }
  };

  const columns: ColumnsType<Tag> = [
    {
      title: 'Nombre',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, tag) => (
        <Link to={`/tags/${tag._id}`}>
          <AntTag color={tag.color} style={styles.nameTag}>
            {name}
          </AntTag>
        </Link>
      ),
    },
    {
      title: 'Estado',
      dataIndex: 'isEnabled',
      key: 'isEnabled',
      width: 140,
      render: (isEnabled: boolean) => (
        <Text type={isEnabled ? undefined : 'secondary'}>
          {isEnabled ? 'Activo' : 'Desactivado'}
        </Text>
      ),
    },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'right',
      width: 120,
      render: (_, tag) => (
        <Space size="small">
          <Tooltip title="Editar">
            <Button
              type="text"
              aria-label={`Editar ${tag.name}`}
              icon={<EditOutlined />}
              onClick={() => openModal(tag)}
              style={styles.editButton}
            />
          </Tooltip>
          <Tooltip title="Borrar">
            <Popconfirm
              title="¿Borrar el tag?"
              description="No se pueden borrar los tags con gastos o ingresos."
              onConfirm={() => handleDelete(tag._id)}
              okText="Sí"
              cancelText="No"
              placement="topRight"
            >
              <Button
                type="text"
                danger
                aria-label={`Borrar ${tag.name}`}
                icon={<DeleteOutlined />}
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
          title="No se han podido cargar los tags"
          description={error.message}
          type="error"
          showIcon
          closable
          style={styles.errorAlert}
        />
      )}

      <Row justify="space-between" align="middle" gutter={[16, 16]} style={styles.headerRow}>
        <Col xs={24} lg={18}>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Tags
            </Title>
            <Text type="secondary">
              Agrupa gastos e ingresos de un viaje, una boda o una obra, sea cual sea su categoría
            </Text>
          </Space>
        </Col>
        <Col xs={24} lg={6}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            size="large"
            onClick={() => openModal(null)}
            block
          >
            Añadir tag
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
          ariaLabel="Estado"
          options={statusOptions}
          value={filters.status}
          onChange={(status) => setFilter('status', status)}
        />
      </FilterBar>

      <Card variant="borderless" style={styles.tableCard}>
        <ResponsiveTable<Tag>
          dataSource={filteredTags}
          columns={columns}
          mobile={{
            title: 'name',
            meta: ['isEnabled'],
            actions: 'actions',
          }}
          rowKey="_id"
          loading={loading}
          pagination={toAntdPagination({ total: filteredTags.length }, page, limit, setPagination)}
          onRow={(tag) => ({ style: tag.isEnabled ? undefined : styles.disabledRow })}
        />
      </Card>

      <Modal
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        title={editingTag ? 'Editar tag' : 'Añadir tag'}
        destroyOnHidden
      >
        <TagForm initialData={editingTag ?? undefined} onSuccess={handleSaved} />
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
  },
  title: {
    margin: 0,
  },
  tableCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
  },
  nameTag: {
    cursor: 'pointer',
  },
  editButton: {
    color: '#1890ff',
  },
  errorAlert: {
    marginBottom: '16px',
  },
  disabledRow: {
    backgroundColor: '#fafafa',
    opacity: 0.6,
  },
};
