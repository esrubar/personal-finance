import React from 'react';
import { Row, Col, Card, Statistic, Typography, Tooltip } from 'antd';
import {
  ArrowUpOutlined,
  ArrowDownOutlined,
  RocketOutlined,
  DollarOutlined,
} from '@ant-design/icons';
import type { SpentFromSavingsLine, Stats } from '../../models/overview';
import { formatAmount, roundTo2 } from '../../utils/numberUtils';
import { OVERVIEW_COLORS } from '../../utils/overviewColors';

const { Text } = Typography;

interface OverviewStatCardsProps {
  stats: Stats;
  spentFromSavingsDetail: SpentFromSavingsLine[];
  loading: boolean;
  error: Error | null;
}

/** Tarjetas del mes: ingresos, gasto total, ahorro y remanente libre. */
export const OverviewStatCards: React.FC<OverviewStatCardsProps> = ({
  stats,
  spentFromSavingsDetail,
  loading,
  error,
}) => {
  // Si falla el resumen, las tarjetas muestran un guion en vez de importes a 0
  const statValue = (value: number) => (error ? '–' : roundTo2(value));
  const statSuffix = error ? undefined : '€';
  const showDetail = !loading && !error;

  const { income, expenses, savings, provisions, spentFromSavings } = stats;
  // Lo apartado para gastos sale del sueldo como un gasto más; lo gastado desde ahorros, no
  const totalSpending = expenses + provisions;
  const monthlyRemainder = income - totalSpending - savings;

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} sm={12} xl={6}>
        <Card variant="borderless" hoverable style={styles.fullHeight}>
          <Statistic
            title="Monthly Income"
            value={statValue(income)}
            loading={loading}
            prefix={<ArrowUpOutlined />}
            suffix={statSuffix}
            styles={{ content: { color: OVERVIEW_COLORS.income } }}
          />
        </Card>
      </Col>
      <Col xs={24} sm={12} xl={6}>
        <Card variant="borderless" hoverable style={styles.fullHeight}>
          <Statistic
            title={
              <Tooltip title="Expenses + money set aside for bills">
                <span>Total Spending</span>
              </Tooltip>
            }
            value={statValue(totalSpending)}
            loading={loading}
            prefix={<ArrowDownOutlined />}
            suffix={statSuffix}
            styles={{ content: { color: OVERVIEW_COLORS.expense } }}
          />
          {showDetail && (
            <div style={styles.breakdown}>
              <Text type="secondary" style={styles.microText}>
                Expenses: {formatAmount(expenses)}€
              </Text>
              <Tooltip title="Contributions to bills funds: money set aside for bills, not savings">
                <Text type="secondary" style={styles.microText}>
                  Set aside for bills: {formatAmount(provisions)}€
                </Text>
              </Tooltip>
            </div>
          )}
        </Card>
      </Col>
      <Col xs={24} sm={12} xl={6}>
        <Card variant="borderless" hoverable style={styles.fullHeight}>
          <Statistic
            title="Savings This Month"
            value={statValue(savings)}
            loading={loading}
            prefix={<RocketOutlined />}
            suffix={statSuffix}
            styles={{ content: { color: OVERVIEW_COLORS.saving } }}
          />
          {showDetail && spentFromSavings > 0 && (
            <Tooltip
              title={
                <>
                  <div>
                    Paid from savings projects: not from this month&apos;s income, so it
                    doesn&apos;t reduce the free remainder
                  </div>
                  <ul style={styles.detailList}>
                    {spentFromSavingsDetail.map((line) => (
                      <li key={`${line.projectName}-${line.categoryName}`}>
                        {line.projectName} · {line.categoryName}: {formatAmount(line.amount)}€
                      </li>
                    ))}
                  </ul>
                </>
              }
            >
              <Text type="secondary" style={styles.microText}>
                Spent from savings: {formatAmount(spentFromSavings)}€
              </Text>
            </Tooltip>
          )}
        </Card>
      </Col>
      <Col xs={24} sm={12} xl={6}>
        <Card variant="borderless" hoverable style={styles.fullHeight}>
          <Statistic
            title={
              <Tooltip title="Income − total spending − savings">
                <span>Free Remainder</span>
              </Tooltip>
            }
            value={statValue(monthlyRemainder)}
            loading={loading}
            prefix={<DollarOutlined />}
            suffix={statSuffix}
            styles={{
              content: {
                color: monthlyRemainder >= 0 ? OVERVIEW_COLORS.remainder : OVERVIEW_COLORS.negative,
              },
            }}
          />
        </Card>
      </Col>
    </Row>
  );
};

const styles = {
  fullHeight: {
    height: '100%',
  },
  breakdown: {
    display: 'flex',
    flexDirection: 'column' as const,
  },
  microText: {
    fontSize: '12px',
  },
  detailList: {
    listStyle: 'none',
    margin: '4px 0 0',
    padding: 0,
  },
};
