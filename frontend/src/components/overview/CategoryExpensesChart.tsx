import React from 'react';
import { Card } from 'antd';
import { Pie } from '@ant-design/charts';
import type { MonthlyComparisonResponse } from '../../models/overview';
import { formatAmount, roundTo2 } from '../../utils/numberUtils';
import { AsyncContent } from '../AsyncContent';

interface CategoryExpensesChartProps {
  spentByNames: MonthlyComparisonResponse['spentByNames'];
  loading: boolean;
  error: Error | null;
}

/** Donut con lo gastado en el mes por categoría. */
export const CategoryExpensesChart: React.FC<CategoryExpensesChartProps> = ({
  spentByNames,
  loading,
  error,
}) => {
  const config = {
    inset: 10,
    data: spentByNames.map((d) => ({ ...d, spentAmount: roundTo2(d.spentAmount) })),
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
    <Card title="Expenses by Category" variant="borderless">
      <AsyncContent loading={loading} error={error} rows={8}>
        <Pie {...config} height={300} />
      </AsyncContent>
    </Card>
  );
};
