import React from 'react';
import { Card, Empty, Progress, Typography } from 'antd';
import { DashboardOutlined } from '@ant-design/icons';
import type { MensualExpenseCompare } from '../../models/mensualExpenseCompare';
import { budgetUsagePercent, formatAmount, roundTo2 } from '../../utils/numberUtils';
import { budgetStatus } from '../../utils/budgetStatus';
import { BUDGET_COLORS } from '../../utils/overviewColors';
import { AsyncContent } from '../AsyncContent';

const { Text } = Typography;

interface CategoryBudgetChartProps {
  // Gasto del mes y presupuesto total
  expenses: number;
  budget: number;
  // Gasto y presupuesto de cada categoría
  comparison: MensualExpenseCompare[];
  loading: boolean;
  error: Error | null;
}

/** Lo que queda del presupuesto o lo que se ha pasado, como texto. */
const remainderText = (spent: number, budget: number) =>
  spent > budget
    ? `+${formatAmount(spent - budget)}€ sobre el presupuesto`
    : `Quedan ${formatAmount(budget - spent)}€`;

/**
 * Gasto del mes frente al presupuesto: el total arriba y una barra por categoría, de mayor a menor
 * gasto, con una marca en su presupuesto. El color indica el estado (ver `budgetStatus`).
 */
export const CategoryBudgetChart: React.FC<CategoryBudgetChartProps> = ({
  expenses,
  budget,
  comparison,
  loading,
  error,
}) => {
  const globalStatus = budgetStatus(expenses, budget);
  const globalPercent = budgetUsagePercent(expenses, budget);

  const rows = comparison
    .map((item) => ({ ...item, spentAmount: roundTo2(item.spentAmount) }))
    .sort((a, b) => b.spentAmount - a.spentAmount || b.budgetAmount - a.budgetAmount);
  // Todas las barras comparten escala: la mayor cifra (gasto o presupuesto) ocupa todo el ancho
  const scale = Math.max(0, ...rows.flatMap((r) => [r.spentAmount, r.budgetAmount]));
  const widthOf = (value: number) => (scale > 0 ? `${(Math.max(0, value) / scale) * 100}%` : '0%');

  return (
    <Card title="Gasto por categoría vs presupuesto" variant="borderless" style={styles.fullHeight}>
      <AsyncContent loading={loading} error={error} rows={8}>
        <div style={{ ...styles.summary, borderLeftColor: BUDGET_COLORS[globalStatus] }}>
          <div style={styles.summaryHeader}>
            <Text strong>
              <DashboardOutlined style={{ color: BUDGET_COLORS[globalStatus] }} /> Presupuesto del
              mes
            </Text>
            {globalPercent !== null && (
              <Text strong style={{ color: BUDGET_COLORS[globalStatus] }}>
                {globalPercent}%
              </Text>
            )}
          </div>
          {globalPercent !== null ? (
            <>
              <Progress
                percent={globalPercent}
                size="small"
                showInfo={false}
                strokeColor={BUDGET_COLORS[globalStatus]}
              />
              <Text type="secondary" style={styles.microText}>
                Gastado {formatAmount(expenses)}€ de {formatAmount(budget)}€ ·{' '}
                {remainderText(expenses, budget)}
              </Text>
            </>
          ) : (
            <Text type="secondary" style={styles.microText}>
              Este mes no tiene presupuesto. Gastado: {formatAmount(expenses)}€
            </Text>
          )}
        </div>

        {rows.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Este mes no hay gastos ni presupuestos"
          />
        ) : (
          <ul style={styles.list}>
            {rows.map((row) => {
              const status = budgetStatus(row.spentAmount, row.budgetAmount);
              const hasBudget = status !== 'noBudget';

              return (
                <li key={row.categoryName} style={styles.row} data-status={status}>
                  <div style={styles.rowHeader}>
                    <Text strong>{row.categoryName}</Text>
                    {hasBudget ? (
                      <Text>
                        {formatAmount(row.spentAmount)}€ /{' '}
                        <Text type="secondary">{formatAmount(row.budgetAmount)}€</Text>
                      </Text>
                    ) : (
                      <Text>
                        {formatAmount(row.spentAmount)}€{' '}
                        <Text type="secondary">· Sin presupuesto</Text>
                      </Text>
                    )}
                  </div>
                  <div style={styles.track}>
                    <div
                      data-testid="spent-bar"
                      style={{
                        ...styles.spentBar,
                        width: widthOf(row.spentAmount),
                        background: BUDGET_COLORS[status],
                      }}
                    />
                    {hasBudget && (
                      <div
                        data-testid="budget-marker"
                        style={{ ...styles.budgetMarker, left: widthOf(row.budgetAmount) }}
                      />
                    )}
                  </div>
                  {hasBudget && (
                    <Text
                      style={{
                        ...styles.microText,
                        color: status === 'over' ? BUDGET_COLORS.over : undefined,
                      }}
                      type={status === 'over' ? undefined : 'secondary'}
                    >
                      {remainderText(row.spentAmount, row.budgetAmount)}
                    </Text>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
};

const styles = {
  fullHeight: {
    height: '100%',
  },
  summary: {
    background: '#fafafa',
    padding: '12px 16px',
    borderRadius: 8,
    borderLeft: '4px solid',
    marginBottom: 16,
  },
  summaryHeader: {
    display: 'flex',
    justifyContent: 'space-between',
  },
  microText: {
    fontSize: '12px',
  },
  list: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
  },
  row: {
    padding: '8px 0',
  },
  rowHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  track: {
    position: 'relative' as const,
    height: 10,
    background: '#f0f0f0',
    borderRadius: 5,
    marginBottom: 2,
  },
  spentBar: {
    height: '100%',
    borderRadius: 5,
  },
  // Línea vertical que marca el presupuesto de la categoría
  budgetMarker: {
    position: 'absolute' as const,
    top: -3,
    width: 2,
    height: 16,
    marginLeft: -1,
    background: '#595959',
  },
};
