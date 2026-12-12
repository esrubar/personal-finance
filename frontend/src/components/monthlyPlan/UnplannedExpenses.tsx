import { Button, Card, Flex, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { CategoryHistory } from '../../models/monthlyPlan';
import { formatAmount } from '../../utils/numberUtils';
import { suggestedAmount } from '../../utils/planHistory';

const { Text } = Typography;

interface UnplannedExpensesProps {
  categories: (CategoryHistory & { name: string })[];
  onAdd: (categoryId: string, amount: number) => void;
}

/** Categorías con gasto en los últimos meses que no están en el plan, con un botón para añadirlas. */
export const UnplannedExpenses = ({ categories, onAdd }: UnplannedExpensesProps) => {
  if (categories.length === 0) return null;

  return (
    <Card
      variant="borderless"
      size="small"
      title="Gastos sin planificar"
      style={{ marginBottom: 16 }}
    >
      <Text type="secondary">
        Categorías con gasto en los últimos 3 meses que no están en este plan. Se añaden con su
        media.
      </Text>
      <Flex gap="small" wrap style={{ marginTop: 12 }}>
        {categories.map((category) => (
          <Button
            key={category.categoryId}
            icon={<PlusOutlined />}
            onClick={() => onAdd(category.categoryId, suggestedAmount(category))}
          >
            {`${category.name} · ${formatAmount(category.average)}/mes`}
          </Button>
        ))}
      </Flex>
    </Card>
  );
};
