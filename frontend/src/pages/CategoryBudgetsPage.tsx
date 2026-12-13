import React, { useState } from 'react';
import {
  Button,
  Modal,
  Card,
  Row,
  Col,
  Typography,
  Space,
  Alert,
  Popconfirm,
  Tooltip,
  message,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, WalletOutlined } from '@ant-design/icons';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { useAllCategoryBudgets } from '../hooks/useCategoryBudgets';
import { useDeleteCategoryBudget } from '../hooks/useCategoryBudgetMutations';
import type { CategoryBudget } from '../models/categoryBudget';
import { CategoryBudgetForm } from '../components/forms/CategoryBudgetForm';
import { formatAmount } from '../utils/numberUtils';

const { Title, Text } = Typography;

export const CategoryBudgetsPage: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<CategoryBudget | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { categoryBudgets, loading, error } = useAllCategoryBudgets(refreshKey);
  const { deleteCategoryBudget } = useDeleteCategoryBudget();

  const handleOpenCreate = () => {
    setEditingBudget(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (budget: CategoryBudget) => {
    setEditingBudget(budget);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingBudget(null);
  };

  const handleSaved = () => {
    handleCloseModal();
    setRefreshKey((prev) => prev + 1);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCategoryBudget(id);
      message.success('Presupuesto borrado');
      setRefreshKey((prev) => prev + 1);
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'No se ha podido borrar el presupuesto');
    }
  };

  const columns = [
    {
      title: 'Categoría',
      dataIndex: 'categoryName',
      key: 'categoryName',
      render: (name: string) => <Text style={styles.categoryText}>{name}</Text>,
    },
    {
      title: 'Importe',
      dataIndex: 'budgetAmount',
      key: 'budgetAmount',
      align: 'right' as const,
      render: (amount: number) => <span style={styles.amountText}>{formatAmount(amount)}</span>,
    },
    {
      title: 'Mes',
      dataIndex: 'month',
      key: 'month',
      align: 'center' as const,
    },
    {
      title: 'Año',
      dataIndex: 'year',
      key: 'year',
      align: 'center' as const,
    },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'right' as const,
      width: 120,
      render: (_: unknown, record: CategoryBudget) => (
        <Space size="small">
          <Tooltip title="Editar">
            <Button type="text" icon={<EditOutlined />} onClick={() => handleOpenEdit(record)} />
          </Tooltip>
          <Tooltip title="Borrar">
            <Popconfirm
              title="¿Borrar el presupuesto?"
              description="Esta acción no se puede deshacer."
              onConfirm={() => handleDelete(record._id!)}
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
          title="No se han podido cargar los presupuestos"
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
              Presupuestos
            </Title>
            <Text type="secondary">Define cuánto quieres gastar al mes en cada categoría</Text>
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
            Añadir presupuesto
          </Button>
        </Col>
      </Row>

      <Card variant="borderless" style={styles.tableCard}>
        <ResponsiveTable
          columns={columns}
          dataSource={categoryBudgets}
          mobile={{
            title: 'categoryName',
            value: 'budgetAmount',
            meta: [
              { key: 'month', withLabel: true },
              { key: 'year', withLabel: true },
            ],
            actions: 'actions',
          }}
          loading={loading}
          rowKey="_id"
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
        />
      </Card>

      <Modal
        open={isModalOpen}
        onCancel={handleCloseModal}
        footer={null}
        title={
          <Space>
            <WalletOutlined style={{ color: '#1890ff' }} />
            <span>
              {editingBudget ? 'Editar presupuesto mensual' : 'Añadir presupuesto mensual'}
            </span>
          </Space>
        }
        destroyOnHidden
      >
        <CategoryBudgetForm initialData={editingBudget ?? undefined} onSuccess={handleSaved} />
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
  categoryText: {
    color: '#1f1f1f',
    fontWeight: 500,
  },
  amountText: {
    fontWeight: 600,
    color: '#262626',
  },
  errorAlert: {
    marginBottom: '16px',
  },
};
