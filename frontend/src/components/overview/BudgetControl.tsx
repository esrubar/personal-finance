import React from 'react';
import { Card, Empty, Progress, Typography } from 'antd';
import { DashboardOutlined } from '@ant-design/icons';
import type { MensualExpenseCompare } from '../../models/mensualExpenseCompare';
import { budgetUsagePercent, formatAmount, roundTo2 } from '../../utils/numberUtils';
import { BUDGET_COLORS } from '../../utils/overviewColors';
import { AsyncContent } from '../AsyncContent';

const { Text } = Typography;

interface BudgetControlProps {
  // Gasto del mes y presupuesto total
  expenses: number;
  budget: number;
  comparison: MensualExpenseCompare[];
  loading: boolean;
  error: Error | null;
}

/** Gasto del mes frente al presupuesto: total y por categoría. */
export const BudgetControl: React.FC<BudgetControlProps> = ({
  expenses,
  budget,
  comparison,
  loading,
  error,
}) => {
  const globalPercent = budgetUsagePercent(expenses, budget);
  const globalColor = expenses > budget ? BUDGET_COLORS.overBudget : BUDGET_COLORS.warning;

  return (
    <Card title="Budget Control (Actual vs Planned)" variant="borderless" style={styles.fullHeight}>
      <AsyncContent loading={loading} error={error} rows={6}>
        <div style={styles.efficiencyBanner}>
          <div style={styles.efficiencyHeader}>
            <Text strong>
              <DashboardOutlined style={styles.dashboardIcon} /> Monthly Global Efficiency
            </Text>
            {globalPercent !== null && (
              <Text strong style={{ color: globalColor }}>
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
                strokeColor={globalColor}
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

        {comparison.length === 0 && (
          <div style={styles.emptyList}>
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </div>
        )}
        <ul style={styles.list}>
          {comparison.map((item, index) => {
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
                    strokeColor={
                      actual > planned ? BUDGET_COLORS.overBudget : BUDGET_COLORS.withinBudget
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      </AsyncContent>
    </Card>
  );
};

const styles = {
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
    color: BUDGET_COLORS.warning,
  },
  microText: {
    fontSize: '12px',
  },
  emptyList: {
    padding: 16,
    textAlign: 'center' as const,
    color: 'rgba(0, 0, 0, 0.25)',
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
  categoryRow: {
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
};
