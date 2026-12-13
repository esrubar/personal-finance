import React from 'react';
import { Alert, Button, Card, Col, Row, Space, Table, Tag as AntTag, Typography } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useNavigate, useParams } from 'react-router-dom';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { AmountStatistic } from '../components/AmountStatistic';
import { AsyncContent } from '../components/AsyncContent';
import { useTagSummary } from '../hooks/useTags';
import type { TagMovement, TagSummary } from '../models/tag';
import { formatApiDay } from '../utils/calendarDay';
import { getColorForCategory } from '../utils/getCategoryColors';
import { formatAmount } from '../utils/numberUtils';

const { Title, Text } = Typography;

const CategoryTag: React.FC<{ category: TagMovement['category'] }> = ({ category }) =>
  category ? (
    <AntTag color={getColorForCategory(category.name)}>{category.name}</AntTag>
  ) : (
    <Text type="secondary">Sin categoría</Text>
  );

const categoryColumns: ColumnsType<TagSummary['byCategory'][number]> = [
  {
    title: 'Categoría',
    key: 'category',
    render: (_, { category }) => <CategoryTag category={category} />,
  },
  {
    title: 'Gastos',
    dataIndex: 'expenses',
    key: 'expenses',
    align: 'right',
    render: (amount: number) => formatAmount(amount),
  },
  {
    title: 'Ingresos',
    dataIndex: 'incomes',
    key: 'incomes',
    align: 'right',
    render: (amount: number) => formatAmount(amount),
  },
];

const movementColumns: ColumnsType<TagMovement> = [
  {
    title: 'Fecha',
    dataIndex: 'transactionDate',
    key: 'transactionDate',
    width: 120,
    render: (date?: string) => (date ? formatApiDay(date) : '-'),
  },
  {
    title: 'Descripción',
    dataIndex: 'description',
    key: 'description',
    render: (description: string | undefined, movement) => (
      <Space orientation="vertical" size={0}>
        {description || <Text type="secondary">Sin descripción</Text>}
        {movement.savingProject && (
          <Text type="secondary" style={styles.note}>
            Pagado con «{movement.savingProject.name}»
          </Text>
        )}
        {movement.isDiscounted && (
          <Text type="secondary" style={styles.note}>
            Ya descontado de su gasto
          </Text>
        )}
      </Space>
    ),
  },
  {
    title: 'Categoría',
    key: 'category',
    width: 160,
    render: (_, { category }) => <CategoryTag category={category} />,
  },
  {
    title: 'Importe',
    dataIndex: 'amount',
    key: 'amount',
    align: 'right',
    width: 140,
    render: (amount: number, { type, isDiscounted }) => (
      <Text
        strong
        type={isDiscounted ? 'secondary' : undefined}
        style={isDiscounted ? undefined : type === 'expense' ? styles.expense : styles.income}
      >
        {formatAmount(type === 'expense' ? -amount : amount)}
      </Text>
    ),
  },
];

export const TagSummaryPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { summary, loading, error } = useTagSummary(id);

  return (
    <div style={styles.pageContainer}>
      <Button
        type="link"
        icon={<ArrowLeftOutlined />}
        onClick={() => navigate(-1)}
        style={styles.backButton}
      >
        Volver
      </Button>

      {error && (
        <Alert
          title="No se ha podido cargar el tag"
          description={error.message}
          type="error"
          showIcon
          style={styles.section}
        />
      )}

      <AsyncContent loading={loading} error={error} rows={8}>
        {summary && (
          <>
            <div style={styles.section}>
              <Title level={2} style={styles.title}>
                {summary.tag.name}
              </Title>
              <Text type="secondary">Todos los movimientos con este tag, de cualquier fecha</Text>
            </div>

            <Row gutter={[16, 16]} style={styles.section}>
              <Col xs={24} md={12}>
                <Card variant="borderless" style={styles.card}>
                  <AmountStatistic title="Gastado" value={summary.totals.expenses} />
                  {summary.totals.fromProjects > 0 && (
                    <Text type="secondary">
                      {formatAmount(summary.totals.fromProjects)} de proyectos de ahorro
                    </Text>
                  )}
                </Card>
              </Col>
              <Col xs={24} md={12}>
                <Card variant="borderless" style={styles.card}>
                  <AmountStatistic title="Ingresado" value={summary.totals.incomes} />
                </Card>
              </Col>
            </Row>

            <Card
              title="Por categoría"
              variant="borderless"
              style={{ ...styles.card, ...styles.section }}
            >
              <Table
                dataSource={summary.byCategory}
                columns={categoryColumns}
                rowKey={({ category }) => category?._id ?? 'none'}
                pagination={false}
                size="small"
                locale={{ emptyText: 'Este tag no tiene movimientos' }}
              />
            </Card>

            <Card title="Movimientos" variant="borderless" style={styles.card}>
              <ResponsiveTable
                dataSource={summary.movements}
                columns={movementColumns}
                mobile={{
                  title: 'description',
                  value: 'amount',
                  meta: ['transactionDate', 'category'],
                }}
                rowKey="_id"
                pagination={{ pageSize: 20, hideOnSinglePage: true }}
                scroll={{ x: 'max-content' }}
                locale={{ emptyText: 'Añade este tag a un gasto o ingreso para verlo aquí' }}
              />
            </Card>
          </>
        )}
      </AsyncContent>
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
  backButton: {
    paddingLeft: 0,
    marginBottom: '8px',
    color: '#8c8c8c',
  },
  section: {
    marginBottom: '16px',
  },
  title: {
    margin: 0,
  },
  card: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
  },
  note: {
    fontSize: '12px',
  },
  expense: {
    color: '#ff4d4f',
  },
  income: {
    color: '#52c41a',
  },
};
