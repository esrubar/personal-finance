import React, { useMemo, useState } from 'react';
import {
  Progress,
  Tag,
  Typography,
  Space,
  Modal,
  message,
  Button,
  Popconfirm,
  Tooltip,
  Card,
  Row,
  Col,
  Alert,
} from 'antd';
import { EditOutlined, DeleteOutlined, PlusOutlined, WalletOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { useSavingProjects } from '../hooks/useSavingProjects';
import { useDeleteSavingProject } from '../hooks/useSavingProjectMutations';
import type { SavingProject } from '../models/savingProject';
import SavingProjectForm from '../components/forms/SavingProjectForm';
import { formatAmount } from '../utils/numberUtils';
import { enumField, textField, useUrlFilters } from '../hooks/useUrlFilters.ts';
import type { FilterValues } from '../hooks/useUrlFilters.ts';
import { toAntdPagination } from '../utils/tablePagination.ts';
import { matchesText } from '../utils/textSearch.ts';
import { FilterBar, SearchFilter, SegmentedFilter } from '../components/filters';
import { isProvision, savingProjectKindLabels } from '../utils/savingProjectKind';
import { savingProjectStatusLabels } from '../utils/savingProjectStatus';

const { Text, Title } = Typography;

const projectFilterSchema = {
  q: textField(),
  status: enumField(['all', 'active', 'completed', 'paused'] as const, 'all'),
  kind: enumField(['all', 'saving', 'provision'] as const, 'all'),
};

type ProjectFilters = FilterValues<typeof projectFilterSchema>;

const statusOptions: { label: string; value: ProjectFilters['status'] }[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Activos', value: 'active' },
  { label: 'Completados', value: 'completed' },
  { label: 'Pausados', value: 'paused' },
];

const kindOptions: { label: string; value: ProjectFilters['kind'] }[] = [
  { label: 'Todos los tipos', value: 'all' },
  { label: savingProjectKindLabels.saving, value: 'saving' },
  { label: savingProjectKindLabels.provision, value: 'provision' },
];

/** Orden de la tabla: los activos primero y los completados al final. */
const statusOrder: Record<SavingProject['status'], number> = { active: 0, paused: 1, completed: 2 };

/**
 * Filtra en el navegador: la lista es corta y se carga entera porque la usan otras pantallas.
 * Se ordena por estado; dentro de cada uno se mantiene el orden de la API (por nombre).
 */
const filterProjects = (projects: SavingProject[], { q, status, kind }: ProjectFilters) =>
  projects
    .filter(
      (p) =>
        matchesText(p.name, q) &&
        (status === 'all' || p.status === status) &&
        (kind === 'all' || (kind === 'provision') === isProvision(p))
    )
    .sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);

export const SavingProjectsPage: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<SavingProject | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const { savingProjects, loading, error } = useSavingProjects(refreshKey);
  const { deleteSavingProject } = useDeleteSavingProject();
  const { filters, page, limit, hasActiveFilters, setFilter, setPagination, clear } =
    useUrlFilters(projectFilterSchema);
  const filteredProjects = useMemo(
    () => filterProjects(savingProjects, filters),
    [savingProjects, filters]
  );
  const navigate = useNavigate();

  // --- Handlers ---
  const handleOpenCreate = () => {
    setEditingProject(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (project: SavingProject) => {
    setEditingProject(project);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingProject(null);
    setRefreshKey((prev) => prev + 1);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteSavingProject(id);
      message.success('Proyecto borrado');
      setRefreshKey((prev) => prev + 1);
    } catch (err) {
      // Si el proyecto tiene movimientos, el backend explica por qué no se puede borrar
      message.error(err instanceof Error ? err.message : 'No se ha podido borrar el proyecto');
    }
  };

  // --- Column Definitions ---
  const columns: ColumnsType<SavingProject> = [
    {
      title: 'Nombre',
      dataIndex: 'name',
      key: 'name',
      // Sin ancho mínimo, las columnas fijas aprietan el nombre hasta partir palabras
      onCell: () => ({ style: { minWidth: 160 } }),
      render: (text) => <Text style={styles.projectName}>{text}</Text>,
    },
    {
      title: 'Estado',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status: SavingProject['status']) => {
        const colors = { active: 'blue', completed: 'green', paused: 'orange' };
        return (
          <Tag color={colors[status] ?? 'default'} style={styles.flatTag}>
            {(savingProjectStatusLabels[status] ?? status).toUpperCase()}
          </Tag>
        );
      },
    },
    {
      title: 'Tipo',
      key: 'kind',
      width: 160,
      render: (_, record) =>
        isProvision(record) ? (
          <Tag color="purple" style={styles.flatTag}>
            {savingProjectKindLabels.provision.toUpperCase()}
          </Tag>
        ) : (
          <Tag color="cyan" style={styles.flatTag}>
            {savingProjectKindLabels.saving.toUpperCase()}
          </Tag>
        ),
    },
    {
      title: 'Saldo',
      key: 'amount',
      width: 140,
      // Un saldo negativo (más gastado que aportado) se resalta en rojo
      render: (_, record) => (
        <Text strong style={{ color: record.amount < 0 ? '#f5222d' : '#52c41a' }}>
          {formatAmount(record.amount)}
        </Text>
      ),
    },
    {
      title: 'Progreso',
      key: 'progress',
      width: 220,
      render: (_, record) => {
        // Un fondo para gastos no tiene meta: se va llenando y vaciando
        if (isProvision(record))
          return (
            <Text type="secondary" style={styles.fallbackText}>
              Fondo para gastos: sin objetivo
            </Text>
          );
        if (!record.goal)
          return (
            <Text type="secondary" style={styles.fallbackText}>
              Sin objetivo
            </Text>
          );
        const percent = Math.round((record.amount / record.goal) * 100);
        return (
          <Space orientation="vertical" style={styles.controlWrapper} size={0}>
            <Progress
              percent={percent}
              size="small"
              status={record.status === 'completed' || percent >= 100 ? 'success' : 'active'}
              strokeColor={percent >= 100 ? '#52c41a' : '#1890ff'}
              style={styles.progressBar}
            />
            <Text style={styles.progressMetrics} type="secondary">
              {formatAmount(record.amount)} de {formatAmount(record.goal)}
            </Text>
          </Space>
        );
      },
    },
    {
      title: 'Falta',
      key: 'remaining',
      width: 140,
      render: (_, record) => {
        if (!record.goal || isProvision(record)) return null;
        const remaining = record.goal - record.amount;
        return remaining > 0 ? (
          <Text type="secondary" style={styles.remainingText}>
            {formatAmount(remaining)}
          </Text>
        ) : (
          <Text type="success" strong style={styles.remainingText}>
            Conseguido
          </Text>
        );
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'right' as const,
      width: 120,
      render: (_, record) => (
        <Space size="small" onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Editar">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => handleOpenEdit(record)}
              style={styles.editButton}
            />
          </Tooltip>

          <Tooltip title="Borrar">
            <Popconfirm
              title="¿Borrar el proyecto?"
              description="Esta acción no se puede deshacer."
              onConfirm={() => handleDelete(record._id)}
              okText="Sí"
              cancelText="No"
              placement="topRight"
            >
              <Button type="text" danger icon={<DeleteOutlined />} />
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
          title="No se han podido cargar los proyectos de ahorro"
          description={error.message}
          type="error"
          showIcon
          closable
          style={styles.errorAlert}
        />
      )}

      {/* Synchronized Dashboard Header Grid */}
      <Row justify="space-between" align="middle" gutter={[16, 16]} style={styles.headerRow}>
        <Col xs={24} lg={18}>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Proyectos de ahorro
            </Title>
            <Text type="secondary">
              Consulta cuánto llevas ahorrado y cuánto falta para cada objetivo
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
            Añadir proyecto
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
        <SegmentedFilter
          ariaLabel="Tipo"
          options={kindOptions}
          value={filters.kind}
          onChange={(kind) => setFilter('kind', kind)}
        />
      </FilterBar>

      {/* Main Table Content Card Container */}
      <Card variant="borderless" style={styles.tableCard}>
        <ResponsiveTable
          dataSource={filteredProjects}
          columns={columns}
          mobile={{
            title: 'name',
            value: 'amount',
            fields: [
              {
                key: 'progress',
                hideLabel: true,
                when: (project) => !!project.goal && !isProvision(project),
              },
            ],
            meta: [
              'status',
              'kind',
              {
                key: 'remaining',
                withLabel: true,
                when: (project) => !!project.goal && !isProvision(project),
              },
            ],
            actions: 'actions',
          }}
          rowKey="_id"
          loading={loading}
          pagination={toAntdPagination(
            { total: filteredProjects.length },
            page,
            limit,
            setPagination
          )}
          onRow={(record) => ({
            onClick: () => navigate(`/entries/${record._id}`),
            style: record.status === 'active' ? styles.clickableRow : styles.inactiveRow,
          })}
        />
      </Card>

      {/* Dynamic Saving Project Form Modal */}
      <Modal
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        title={
          <Space style={styles.modalTitle}>
            <WalletOutlined style={editingProject ? styles.editIcon : styles.addIcon} />
            <span>
              {editingProject ? 'Editar proyecto de ahorro' : 'Añadir proyecto de ahorro'}
            </span>
          </Space>
        }
        destroyOnHidden
      >
        <SavingProjectForm initialData={editingProject || undefined} onSuccess={handleCloseModal} />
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
  projectName: {
    color: '#1f1f1f',
    fontWeight: 500,
  },
  flatTag: {
    margin: 0,
    fontWeight: 600,
    fontSize: '11px',
    borderRadius: '4px',
  },
  controlWrapper: {
    width: '100%',
  },
  progressBar: {
    margin: 0,
    paddingRight: '8px',
  },
  progressMetrics: {
    fontSize: '12px',
    marginTop: '2px',
    display: 'block',
  },
  fallbackText: {
    fontStyle: 'italic',
  },
  remainingText: {
    fontWeight: 500,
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
  inactiveRow: {
    cursor: 'pointer',
    backgroundColor: '#fafafa',
    opacity: 0.6,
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
