import { Typography, Card, Row, Col, Button, Progress, Space, Tag } from 'antd';
import { ArrowLeftOutlined, CheckCircleOutlined, CalculatorOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { useSavingProjectDetails } from '../hooks/useSavingProjects.ts';
import { useNavigate, useParams } from 'react-router-dom';
import { getColorForCategory } from '../utils/getCategoryColors.ts';
import { AmountStatistic } from '../components/AmountStatistic';
import { formatAmount, roundTo2 } from '../utils/numberUtils';
import type { SavingEntryDto } from '../models/savingEntries.ts';
import { isProvision, savingProjectKindLabels } from '../utils/savingProjectKind';
import { formatApiDay } from '../utils/calendarDay.ts';

const { Title, Paragraph, Text } = Typography;

/**
 * El backend identifica las aportaciones del plan por su nota ("Monthly Plan 12/2026"), así que el
 * dato guardado no se puede cambiar: se traduce solo al mostrarlo.
 */
const translateNote = (note?: string) => note?.replace(/^Monthly Plan (?=\d)/, 'Plan mensual ');

export const SavingEntryPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { savingProject: project } = useSavingProjectDetails(id!);

  const rawCalculatedTotal =
    project?.savingEntries?.reduce((sum, entry) => sum + (entry.amount || 0), 0) ?? 0;
  const calculatedTotal = roundTo2(rawCalculatedTotal);
  const hasMismatch = project && project.amount !== calculatedTotal;

  const provision = !!project && isProvision(project);
  // Un fondo para gastos no tiene meta: no se muestra ni el objetivo ni el progreso
  const showGoal = !!project?.goal && !provision;
  const percent = project?.goal ? Math.round(((project.amount || 0) / project.goal) * 100) : 0;

  const columns: ColumnsType<SavingEntryDto> = [
    {
      title: 'Fecha',
      dataIndex: 'date',
      key: 'date',
      width: 140,
      render: (date: string) => <Text>{formatApiDay(date)}</Text>,
    },
    {
      title: 'Importe',
      dataIndex: 'amount',
      key: 'amount',
      width: 160,
      render: (amount: number) => {
        const isNegative = amount < 0;
        return (
          <span style={isNegative ? styles.negativeAmount : styles.positiveAmount}>
            {isNegative ? '' : '+'}
            {formatAmount(amount)}
          </span>
        );
      },
    },
    {
      title: 'Categoría',
      dataIndex: ['category', 'name'],
      key: 'category',
      width: 160,
      render: (name?: string) =>
        name ? (
          <Tag color={getColorForCategory(name)} style={styles.flatTag}>
            {name}
          </Tag>
        ) : (
          <Text type="secondary">-</Text>
        ),
    },
    {
      title: 'Nota',
      dataIndex: 'note',
      key: 'note',
      render: (note: string) => (
        <Paragraph ellipsis={{ rows: 1 }} style={styles.noteText}>
          {translateNote(note) || '-'}
        </Paragraph>
      ),
    },
  ];

  if (!project) return null;

  return (
    <div style={styles.pageContainer}>
      <Button
        type="link"
        icon={<ArrowLeftOutlined />}
        onClick={() => navigate(-1)}
        style={styles.backButton}
      >
        Volver a proyectos de ahorro
      </Button>

      <Card variant="borderless" style={styles.summaryCard}>
        <Row gutter={[24, 24]} align="middle">
          <Col xs={24} md={12}>
            <Space orientation="vertical" size={4}>
              <Space size={8} align="center">
                <Title level={2} style={styles.title}>
                  {project.name}
                </Title>
                {provision && (
                  <Tag color="purple" style={styles.flatTag}>
                    {savingProjectKindLabels.provision}
                  </Tag>
                )}
              </Space>
              {hasMismatch ? (
                <Tag color="warning" icon={<CalculatorOutlined />} style={styles.balanceTag}>
                  Los movimientos suman {formatAmount(calculatedTotal)} (no coincide con el saldo)
                </Tag>
              ) : (
                <Tag color="success" icon={<CheckCircleOutlined />} style={styles.balanceTag}>
                  El saldo coincide con los movimientos ({formatAmount(calculatedTotal)})
                </Tag>
              )}
            </Space>
          </Col>

          <Col xs={12} md={6}>
            <AmountStatistic
              title={provision ? 'Saldo del fondo' : 'Total ahorrado'}
              value={project.amount}
              styles={project.amount < 0 ? { content: styles.negativeBalance } : undefined}
            />
          </Col>

          {showGoal && (
            <Col xs={12} md={6}>
              <AmountStatistic title="Objetivo" value={project.goal!} />
            </Col>
          )}

          {showGoal && (
            <Col span={24} style={styles.progressWrapper}>
              <Space orientation="vertical" style={styles.fullWidth} size={4}>
                <div style={styles.progressLabelRow}>
                  <span style={styles.progressLabel}>Progreso</span>
                  <span style={styles.progressPercentage}>{percent}%</span>
                </div>
                <Progress
                  percent={percent}
                  showInfo={false}
                  status={percent >= 100 ? 'success' : 'active'}
                  strokeColor={percent >= 100 ? '#52c41a' : '#1890ff'}
                />
              </Space>
            </Col>
          )}
        </Row>
      </Card>

      <Title level={4} style={styles.sectionTitle}>
        Historial de movimientos
      </Title>

      <Card variant="borderless" style={styles.tableCard}>
        <ResponsiveTable
          dataSource={project.savingEntries}
          columns={columns}
          mobile={{
            title: 'note',
            value: 'amount',
            meta: ['date', { key: 'category', when: (entry) => !!entry.category }],
          }}
          rowKey="_id"
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          bordered={false}
        />
      </Card>
    </div>
  );
};

const styles = {
  pageContainer: {
    padding: '24px',
    background: '#f5f7fa',
    minHeight: '100vh',
  },
  backButton: {
    paddingLeft: 0,
    marginBottom: '16px',
    fontWeight: 500,
  },
  summaryCard: {
    marginBottom: '24px',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
  },
  title: {
    margin: 0,
    color: '#1f1f1f',
  },
  fullWidth: {
    width: '100%',
  },
  progressWrapper: {
    marginTop: '8px',
  },
  progressLabelRow: {
    display: 'flex',
    justifyContent: 'space-between',
  },
  progressLabel: {
    color: '#8c8c8c',
    fontSize: '14px',
  },
  progressPercentage: {
    fontWeight: 600,
  },
  sectionTitle: {
    marginBottom: '16px',
    color: '#262626',
  },
  tableCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
  },
  positiveAmount: {
    fontWeight: 600,
    color: '#52c41a',
  },
  negativeAmount: {
    fontWeight: 600,
    color: '#ff4d4f',
  },
  negativeBalance: {
    color: '#f5222d',
  },
  flatTag: {
    margin: 0,
    fontWeight: 600,
    fontSize: '11px',
    borderRadius: '4px',
  },
  // El texto es largo: en el móvil tiene que poder partirse en dos líneas
  balanceTag: {
    whiteSpace: 'normal' as const,
  },
  noteText: {
    margin: 0,
    color: '#434343',
  },
};
