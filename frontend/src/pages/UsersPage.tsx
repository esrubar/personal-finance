import React, { useMemo, useState } from 'react';
import {
  Button,
  Space,
  Modal,
  Popconfirm,
  message,
  Card,
  Row,
  Col,
  Typography,
  Alert,
  Tag,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, UserOutlined } from '@ant-design/icons';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { useUsers } from '../hooks/useUsers';
import { useDeleteUser } from '../hooks/useUserMutations';
import type { User } from '../models/user';
import { UserForm } from '../components/forms/UserForm.tsx';
import { enumField, textField, useUrlFilters } from '../hooks/useUrlFilters.ts';
import type { FilterValues } from '../hooks/useUrlFilters.ts';
import { toAntdPagination } from '../utils/tablePagination.ts';
import { matchesText } from '../utils/textSearch.ts';
import { FilterBar, SearchFilter, SegmentedFilter } from '../components/filters';

const { Title, Text } = Typography;

const userFilterSchema = {
  q: textField(),
  role: enumField(['all', 'admin', 'user'] as const, 'all'),
};

type UserFilters = FilterValues<typeof userFilterSchema>;

const roleOptions: { label: string; value: UserFilters['role'] }[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Administradores', value: 'admin' },
  { label: 'Usuarios', value: 'user' },
];

const roleLabels: Record<User['role'], string> = {
  admin: 'Administrador',
  user: 'Usuario',
};

/** Filtra en el navegador: la lista de usuarios es corta y se carga entera. */
const filterUsers = (users: User[], { q, role }: UserFilters) =>
  users.filter((u) => matchesText(u.name, q) && (role === 'all' || u.role === role));

export const UsersPage: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { users, loading, error } = useUsers(refreshKey);
  const { deleteUser, loading: deleting } = useDeleteUser();
  const { filters, page, limit, hasActiveFilters, setFilter, setPagination, clear } =
    useUrlFilters(userFilterSchema);
  const filteredUsers = useMemo(() => filterUsers(users, filters), [users, filters]);

  const columns = [
    {
      title: 'Nombre',
      dataIndex: 'name',
      key: 'name',
      render: (name: string) => <Text style={styles.userName}>{name}</Text>,
    },
    {
      title: 'Rol',
      dataIndex: 'role',
      key: 'role',
      width: 140,
      render: (role: User['role']) => (
        <Tag color={role === 'admin' ? 'purple' : 'blue'} style={styles.flatTag}>
          {(roleLabels[role] ?? role).toUpperCase()}
        </Tag>
      ),
    },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'right' as const,
      width: 120,
      render: (_: unknown, record: User) => (
        <Space size="middle">
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingUser(record);
              setIsModalOpen(true);
            }}
            style={styles.editButton}
          />
          <Popconfirm
            title="¿Borrar el usuario?"
            description="Esta acción no se puede deshacer."
            onConfirm={async () => {
              try {
                await deleteUser(record._id);
                message.success('Usuario borrado');
                setRefreshKey((prev) => prev + 1);
              } catch (err) {
                message.error(
                  err instanceof Error ? err.message : 'No se ha podido borrar el usuario'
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
    setEditingUser(null);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingUser(null);
  };

  return (
    <div style={styles.pageContainer}>
      {error && (
        <Alert
          title="No se han podido cargar los usuarios"
          description={error.message}
          type="error"
          showIcon
          closable
          style={styles.errorAlert}
        />
      )}

      {/* Dashboard Common Header */}
      <Row justify="space-between" align="middle" style={styles.headerRow}>
        <Col>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Usuarios
            </Title>
            <Text type="secondary">Gestiona quién puede entrar en la aplicación</Text>
          </Space>
        </Col>
        <Col>
          <Button type="primary" icon={<PlusOutlined />} size="large" onClick={handleOpenModal}>
            Añadir usuario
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
          ariaLabel="Rol"
          options={roleOptions}
          value={filters.role}
          onChange={(role) => setFilter('role', role)}
        />
      </FilterBar>

      {/* User List Table */}
      <Card variant="borderless" style={styles.tableCard}>
        <ResponsiveTable
          columns={columns}
          dataSource={filteredUsers}
          mobile={{
            title: 'name',
            meta: ['role'],
            actions: 'actions',
          }}
          loading={loading}
          rowKey="_id"
          pagination={toAntdPagination({ total: filteredUsers.length }, page, limit, setPagination)}
        />
      </Card>

      {/* Unified Create/Edit Modal */}
      <Modal
        open={isModalOpen}
        onCancel={handleCloseModal}
        footer={null}
        title={
          <Space style={styles.modalTitle}>
            <UserOutlined style={editingUser ? styles.editIcon : styles.addIcon} />
            <span>{editingUser ? 'Editar usuario' : 'Añadir usuario'}</span>
          </Space>
        }
        destroyOnHidden
      >
        <UserForm
          initialData={editingUser || undefined}
          onSuccess={() => {
            handleCloseModal();
            setRefreshKey((prev) => prev + 1);
          }}
        />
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
  tableCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
  },
  userName: {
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
