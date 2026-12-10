import React from 'react';
import { Row, Col, Card, Statistic, Typography, Tooltip } from 'antd';
import {
  ArrowUpOutlined,
  ArrowDownOutlined,
  RocketOutlined,
  DollarOutlined,
} from '@ant-design/icons';
import type { MonthTotals, SpentFromSavingsLine, Stats } from '../../models/overview';
import { formatAmount, roundTo2 } from '../../utils/numberUtils';
import { CHANGE_COLORS, OVERVIEW_COLORS } from '../../utils/overviewColors';
import { monthChange } from '../../utils/monthChange';

const { Text } = Typography;

/** Variación frente al mes anterior, en verde si es buena y en rojo si es mala. */
const MonthChangeText: React.FC<{
  current: number;
  previous: number;
  higherIsBetter: boolean;
  previousLabel: string;
}> = ({ current, previous, higherIsBetter, previousLabel }) => {
  const change = monthChange(current, previous, higherIsBetter);
  if (!change) return null;
  const arrow = { up: '↑', down: '↓', same: '=' }[change.direction];

  return (
    <Text style={{ ...styles.microText, color: CHANGE_COLORS[change.tone] }}>
      {arrow} {Math.abs(change.percent)}% vs {previousLabel}
    </Text>
  );
};

interface OverviewStatCardsProps {
  stats: Stats;
  // Cifras del mes anterior y su nombre ("noviembre")
  previousStats: MonthTotals;
  previousLabel: string;
  spentFromSavingsDetail: SpentFromSavingsLine[];
  loading: boolean;
  error: Error | null;
}

/** Tarjetas del mes: ingresos, gasto total, ahorro y remanente libre. */
export const OverviewStatCards: React.FC<OverviewStatCardsProps> = ({
  stats,
  previousStats,
  previousLabel,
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
  const previousSpending = previousStats.expenses + previousStats.provisions;

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} sm={12} xl={6}>
        <Card variant="borderless" hoverable style={styles.fullHeight}>
          <Statistic
            title="Ingresos del mes"
            value={statValue(income)}
            loading={loading}
            prefix={<ArrowUpOutlined />}
            suffix={statSuffix}
            styles={{ content: { color: OVERVIEW_COLORS.income } }}
          />
          {showDetail && (
            <MonthChangeText
              current={income}
              previous={previousStats.income}
              higherIsBetter
              previousLabel={previousLabel}
            />
          )}
        </Card>
      </Col>
      <Col xs={24} sm={12} xl={6}>
        <Card variant="borderless" hoverable style={styles.fullHeight}>
          <Statistic
            title={
              <Tooltip title="Gastos + lo apartado para facturas">
                <span>Gasto total</span>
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
              <MonthChangeText
                current={totalSpending}
                previous={previousSpending}
                higherIsBetter={false}
                previousLabel={previousLabel}
              />
              <Text type="secondary" style={styles.microText}>
                Gastos: {formatAmount(expenses)}€
              </Text>
              <Tooltip title="Aportaciones a fondos para gastos: dinero apartado para facturas, no es ahorro">
                <Text type="secondary" style={styles.microText}>
                  Apartado para facturas: {formatAmount(provisions)}€
                </Text>
              </Tooltip>
            </div>
          )}
        </Card>
      </Col>
      <Col xs={24} sm={12} xl={6}>
        <Card variant="borderless" hoverable style={styles.fullHeight}>
          <Statistic
            title="Ahorro del mes"
            value={statValue(savings)}
            loading={loading}
            prefix={<RocketOutlined />}
            suffix={statSuffix}
            styles={{ content: { color: OVERVIEW_COLORS.saving } }}
          />
          {showDetail && (
            <div style={styles.breakdown}>
              <MonthChangeText
                current={savings}
                previous={previousStats.savings}
                higherIsBetter
                previousLabel={previousLabel}
              />
            </div>
          )}
          {showDetail && spentFromSavings > 0 && (
            <Tooltip
              title={
                <>
                  <div>
                    Pagado desde proyectos de ahorro: no sale de los ingresos del mes, así que no
                    reduce el remanente libre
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
                Gastado de ahorros: {formatAmount(spentFromSavings)}€
              </Text>
            </Tooltip>
          )}
        </Card>
      </Col>
      <Col xs={24} sm={12} xl={6}>
        <Card variant="borderless" hoverable style={styles.fullHeight}>
          <Statistic
            title={
              <Tooltip title="Ingresos − gasto total − ahorro">
                <span>Remanente libre</span>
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
