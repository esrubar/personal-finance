import React, { useState } from 'react';
import {
  Row,
  Col,
  Card,
  Statistic,
  Progress,
  Typography,
  Space,
  Empty,
  DatePicker,
  Alert,
} from 'antd';
import {
  ArrowUpOutlined,
  ArrowDownOutlined,
  RocketOutlined,
  SafetyOutlined,
  CalendarOutlined,
  WalletOutlined,
  DollarOutlined,
  DashboardOutlined,
} from '@ant-design/icons';
import { Column, Pie } from '@ant-design/charts';
import dayjs, { Dayjs } from 'dayjs';
import { useMensualStats } from '../hooks/useOverview.ts';
import { useSavingProjects } from '../hooks/useSavingProjects.ts';
import { budgetUsagePercent, formatAmount, roundTo2 } from '../utils/numberUtils';
import { AsyncContent } from '../components/AsyncContent';

const { Title, Text } = Typography;

export const OverviewPage: React.FC = () => {
  const [selectedDate, setSelectedDate] = useState<Dayjs>(dayjs());
  const [refreshKey] = useState(0);

  const month = selectedDate.month() + 1;
  const year = selectedDate.year();

  const {
    overviewData,
    loading: overviewLoading,
    error: overviewError,
  } = useMensualStats(month, year, refreshKey);
  const {
    savingProjects = [],
    loading: savingProjectsLoading,
    error: savingProjectsError,
  } = useSavingProjects(refreshKey);

  // Si falla el resumen, las tarjetas muestran un guion en vez de importes a 0
  const statValue = (value: number) => (overviewError ? '–' : roundTo2(value));
  const statSuffix = overviewError ? undefined : '€';

  const income = overviewData?.stats?.income || 0;
  const expenses = overviewData?.stats?.expenses || 0;
  const savings = overviewData?.stats?.savings || 0;
  const budget = overviewData?.stats?.budget ?? 0;
  const globalPercent = budgetUsagePercent(expenses, budget);

  const monthlyRemainder = income - expenses - savings;
  const totalHistoricalSavings = savingProjects.reduce((acc, proj) => acc + (proj.amount || 0), 0);
  const activeSavingProjects = savingProjects.filter((proj) => proj.amount > 0);

  const budgetComparison = overviewData.monthlyComparison.comparison ?? [];

  const evolutionConfig = {
    data: (overviewData.evolution ?? []).map((d: { value: number }) => ({
      ...d,
      value: roundTo2(d.value),
    })),
    xField: 'month',
    yField: 'value',
    colorField: 'type',
    group: true,
    // Color fijo por tipo, sin depender del orden en que lleguen los datos
    scale: { color: { domain: ['income', 'expense'], range: ['#52c41a', '#ff4d4f'] } },
    style: { radiusTopLeft: 4, radiusTopRight: 4 },
  };

  const categoryConfig = {
    inset: 10,
    data: (overviewData.monthlyComparison.spentByNames ?? []).map((d: { spentAmount: number }) => ({
      ...d,
      spentAmount: roundTo2(d.spentAmount),
    })),
    angleField: 'spentAmount',
    colorField: 'categoryName',
    radius: 1,
    innerRadius: 0.6,
    label: {
      text: 'spentAmount',
      position: 'inside',
      style: {
        fontSize: 12,
        textAlign: 'center',
      },
    },
    tooltip: {
      items: [
        (d: { categoryName: string; spentAmount: number }) => ({
          name: d.categoryName,
          value: `${formatAmount(d.spentAmount)}€`,
        }),
      ],
    },
    interactions: [{ type: 'element-selected' }, { type: 'element-active' }],
  };

  return (
    <div style={styles.pageContainer}>
      <Row justify="space-between" align="middle" style={styles.headerRow}>
        <Col>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Financial Dashboard
            </Title>
            <Text type="secondary">Viewing data for {selectedDate.format('MMMM YYYY')}</Text>
          </Space>
        </Col>
        <Col>
          <Card size="small" variant="borderless" style={styles.headerCard}>
            <Space>
              <CalendarOutlined style={styles.calendarIcon} />
              <Text strong>Period:</Text>
              <DatePicker
                picker="month"
                value={selectedDate}
                onChange={(date) => date && setSelectedDate(date)}
                allowClear={false}
                format="MMMM YYYY"
                placeholder="Select month"
              />
            </Space>
          </Card>
        </Col>
      </Row>

      {overviewError && (
        <Alert
          type="error"
          showIcon
          style={styles.alert}
          title="No se pudo cargar el resumen del mes."
        />
      )}
      {savingProjectsError && (
        <Alert
          type="error"
          showIcon
          style={styles.alert}
          title="No se pudieron cargar los proyectos de ahorro."
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={6}>
          <Card variant="borderless" hoverable>
            <Statistic
              title="Monthly Income"
              value={statValue(income)}
              loading={overviewLoading}
              prefix={<ArrowUpOutlined />}
              suffix={statSuffix}
              styles={{ content: styles.incomeValue }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card variant="borderless" hoverable>
            <Statistic
              title="Total Expenses"
              value={statValue(expenses)}
              loading={overviewLoading}
              prefix={<ArrowDownOutlined />}
              suffix={statSuffix}
              styles={{ content: styles.expensesValue }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card variant="borderless" hoverable>
            <Statistic
              title="Savings This Month"
              value={statValue(savings)}
              loading={overviewLoading}
              prefix={<RocketOutlined />}
              suffix={statSuffix}
              styles={{ content: styles.savingsValue }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card variant="borderless" hoverable>
            <Statistic
              title="Free Remainder"
              value={statValue(monthlyRemainder)}
              loading={overviewLoading}
              prefix={<DollarOutlined />}
              suffix={statSuffix}
              styles={{ content: { color: monthlyRemainder >= 0 ? '#722ed1' : '#f5222d' } }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={styles.chartsRow}>
        <Col xs={24} lg={16}>
          <Card title="Monthly Balance (Evolution)" variant="borderless">
            <AsyncContent loading={overviewLoading} error={overviewError} rows={8}>
              <Column {...evolutionConfig} height={300} />
            </AsyncContent>
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title="Expenses by Category" variant="borderless">
            <AsyncContent loading={overviewLoading} error={overviewError} rows={8}>
              <Pie {...categoryConfig} height={300} />
            </AsyncContent>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={styles.bottomRow}>
        <Col xs={24} md={12}>
          <Card
            title="Budget Control (Actual vs Planned)"
            variant="borderless"
            style={styles.fullHeight}
          >
            <AsyncContent loading={overviewLoading} error={overviewError} rows={6}>
              <div style={styles.efficiencyBanner}>
                <div style={styles.efficiencyHeader}>
                  <Text strong>
                    <DashboardOutlined style={styles.dashboardIcon} /> Monthly Global Efficiency
                  </Text>
                  {globalPercent !== null && (
                    <Text strong style={{ color: expenses > budget ? '#f5222d' : '#faad14' }}>
                      {globalPercent}%
                    </Text>
                  )}
                </div>
                {globalPercent !== null ? (
                  <>
                    <Progress
                      percent={globalPercent}
                      size="small"
                      status={expenses > budget ? 'exception' : 'active'}
                      strokeColor={expenses > budget ? '#f5222d' : '#faad14'}
                    />
                    <Text type="secondary" style={styles.microText}>
                      Spent {formatAmount(expenses)}€ of a total budget of {formatAmount(budget)}€
                    </Text>
                  </>
                ) : (
                  <Text type="secondary" style={styles.microText}>
                    Este mes no tiene presupuesto. Gastado: {formatAmount(expenses)}€
                  </Text>
                )}
              </div>

              {budgetComparison.length === 0 && (
                <div style={styles.emptyList}>
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
                </div>
              )}
              <ul style={styles.list}>
                {budgetComparison.map((item, index) => {
                  const actual = roundTo2(item.spentAmount);
                  const planned = item.budgetAmount;
                  const percent = budgetUsagePercent(actual, planned);

                  return (
                    <li key={index} style={index > 0 ? styles.separatedListItem : styles.listItem}>
                      <div style={styles.categoryRow}>
                        <Text strong>{item.categoryName}</Text>
                        {percent !== null ? (
                          <Text>
                            {formatAmount(actual)}€ /{' '}
                            <Text type="secondary">{formatAmount(planned)}€</Text>
                          </Text>
                        ) : (
                          <Text>
                            {formatAmount(actual)}€ <Text type="secondary">· Sin presupuesto</Text>
                          </Text>
                        )}
                      </div>
                      {percent !== null && (
                        <Progress
                          percent={percent}
                          size="small"
                          strokeColor={actual > planned ? '#ff4d4f' : '#1890ff'}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </AsyncContent>
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card title="Savings Funds & Projects" variant="borderless" style={styles.fullHeight}>
            <AsyncContent loading={savingProjectsLoading} error={savingProjectsError} rows={6}>
              <div style={styles.historicalSavingsBanner}>
                <Statistic
                  title={
                    <Text strong style={styles.historicalSavingsTitle}>
                      Total Saved (Historical)
                    </Text>
                  }
                  value={roundTo2(totalHistoricalSavings)}
                  prefix={<WalletOutlined style={styles.walletIcon} />}
                  suffix="€"
                  styles={{ content: styles.historicalSavingsValue }}
                />
              </div>

              <Text type="secondary" strong style={styles.sectionTitle}>
                Active Savings Buckets
              </Text>

              {activeSavingProjects.length === 0 && (
                <div style={styles.emptyList}>No active savings projects with positive balance</div>
              )}
              <ul style={styles.list}>
                {activeSavingProjects.map((proj, index) => {
                  const hasGoal = !!proj.goal;
                  const percent = hasGoal ? Math.round((proj.amount / proj.goal!) * 100) : 0;

                  return (
                    <li
                      key={proj._id}
                      style={index > 0 ? styles.separatedListItem : styles.listItem}
                    >
                      <div style={{ ...styles.projectRow, marginBottom: hasGoal ? 6 : 0 }}>
                        <Space size={8}>
                          <SafetyOutlined style={{ color: hasGoal ? '#52c41a' : '#1890ff' }} />
                          <Text strong>{proj.name}</Text>
                          {!hasGoal && (
                            <Text type="secondary" style={styles.freeBadge}>
                              No goal set
                            </Text>
                          )}
                        </Space>
                        <Text strong style={styles.projectAmount}>
                          {formatAmount(proj.amount)}€
                        </Text>
                      </div>

                      {hasGoal && (
                        <div style={styles.goalProgressRow}>
                          <Progress
                            percent={percent}
                            strokeColor="#52c41a"
                            size="small"
                            showInfo={false}
                            style={styles.progressFlex}
                          />
                          <Text type="secondary" style={styles.goalText}>
                            {percent}% of {formatAmount(proj.goal)}€
                          </Text>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </AsyncContent>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

const styles = {
  pageContainer: {
    padding: '24px',
    background: '#f5f7fa',
    minHeight: '100vh',
  },
  headerRow: {
    marginBottom: 24,
  },
  alert: {
    marginBottom: 16,
  },
  title: {
    margin: 0,
  },
  headerCard: {
    boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
  },
  calendarIcon: {
    color: '#1890ff',
  },
  incomeValue: {
    color: '#52c41a',
  },
  expensesValue: {
    color: '#ff4d4f',
  },
  savingsValue: {
    color: '#1890ff',
  },
  chartsRow: {
    marginTop: 24,
  },
  bottomRow: {
    marginTop: 24,
  },
  fullHeight: {
    height: '100%',
  },
  efficiencyBanner: {
    background: '#fffbe6',
    padding: '14px 16px',
    borderRadius: '8px',
    marginBottom: 20,
    border: '1px solid #ffe58f',
  },
  efficiencyHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  dashboardIcon: {
    color: '#faad14',
  },
  microText: {
    fontSize: '12px',
  },
  categoryRow: {
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  historicalSavingsBanner: {
    background: '#e6f7ff',
    padding: '16px',
    borderRadius: '8px',
    marginBottom: 20,
  },
  historicalSavingsTitle: {
    color: '#0050b3',
  },
  walletIcon: {
    color: '#1890ff',
  },
  historicalSavingsValue: {
    color: '#0050b3',
    fontWeight: 700,
  },
  sectionTitle: {
    display: 'block',
    marginBottom: 8,
  },
  list: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
  },
  listItem: {
    padding: '12px 0',
  },
  separatedListItem: {
    padding: '12px 0',
    borderTop: '1px solid rgba(5, 5, 5, 0.06)',
  },
  emptyList: {
    padding: 16,
    textAlign: 'center' as const,
    color: 'rgba(0, 0, 0, 0.25)',
  },
  projectRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  freeBadge: {
    fontSize: '11px',
    background: '#f0f0f0',
    padding: '2px 6px',
    borderRadius: '4px',
  },
  projectAmount: {
    fontSize: '15px',
    color: '#262626',
  },
  goalProgressRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  progressFlex: {
    flex: 1,
    margin: 0,
  },
  goalText: {
    fontSize: '12px',
    minWidth: '85px',
    textAlign: 'right' as const,
  },
};
