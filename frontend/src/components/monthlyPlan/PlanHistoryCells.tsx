import { Button, Flex, Tooltip, Typography } from 'antd';
import type { CategoryHistory, PlanHistory } from '../../models/monthlyPlan';
import { getMonthNameCapitalized } from '../../utils/dateUtils';
import { formatAmount, formatAxisAmount } from '../../utils/numberUtils';
import { PLAN_DEVIATION_COLORS } from '../../utils/overviewColors';
import { planDeviation, suggestedAmount, type PlanDeviation } from '../../utils/planHistory';

const { Text } = Typography;

const DEVIATION_TEXTS: Record<PlanDeviation, string | null> = {
  over: 'El último mes se gastó más de un 25 % por encima de lo previsto',
  warning: 'El último mes se gastó más de un 10 % por encima de lo previsto',
  below: 'Los 3 meses se gastó más de un 25 % por debajo de lo previsto',
  within: null,
};

const plannedText = (planned: number | null) =>
  planned === null ? 'Sin plan' : formatAmount(planned);

interface LastMonthCellProps {
  category?: CategoryHistory;
  months: PlanHistory['months'];
}

/** Lo previsto y lo gastado el último mes, con el detalle de los 3 meses al pasar el ratón. */
export const LastMonthCell = ({ category, months }: LastMonthCellProps) => {
  const last = category?.months[category.months.length - 1];
  if (!category || !last) return <Text type="secondary">—</Text>;

  const deviation = planDeviation(category);
  return (
    <Tooltip
      title={
        <>
          {months.map(({ month, year }, index) => (
            <div key={`${year}-${month}`}>
              {getMonthNameCapitalized(month)}: {plannedText(category.months[index].planned)} →{' '}
              {formatAmount(category.months[index].spent)}
            </div>
          ))}
          {DEVIATION_TEXTS[deviation] && (
            <div style={{ marginTop: 8 }}>{DEVIATION_TEXTS[deviation]}</div>
          )}
        </>
      }
    >
      {/* Con `tabIndex` el detalle también se abre con el teclado o al tocar */}
      <span tabIndex={0}>
        <Text type="secondary">{plannedText(last.planned)} → </Text>
        <Text strong style={{ color: PLAN_DEVIATION_COLORS[deviation] }}>
          {formatAmount(last.spent)}
        </Text>
      </span>
    </Tooltip>
  );
};

interface AverageCellProps {
  history?: { average: number };
  /** Meses con los que se calcula la media. */
  monthCount: number;
  /** Importe actual de la línea: si ya es el propuesto, no hace falta el botón. */
  amount: number;
  /** Aviso, si el importe se queda corto: la media sale en rojo y el texto al pasar el ratón. */
  warning?: string;
  onUse: (amount: number) => void;
}

/** Media de lo gastado, con un botón para usarla como importe de la línea. */
export const AverageCell = ({ history, monthCount, amount, warning, onUse }: AverageCellProps) => {
  if (!history) return <Text type="secondary">—</Text>;

  const suggested = suggestedAmount(history);
  return (
    <Flex align="center" justify="space-between" gap="small" wrap>
      <Tooltip title={warning}>
        <Flex vertical tabIndex={warning ? 0 : undefined}>
          <Text strong={!!warning} style={{ color: warning && PLAN_DEVIATION_COLORS.over }}>
            {formatAmount(history.average)}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {monthCount === 1 ? '1 mes' : `${monthCount} meses`}
          </Text>
        </Flex>
      </Tooltip>
      {amount !== suggested && (
        <Button size="small" onClick={() => onUse(suggested)}>
          Usar {formatAxisAmount(suggested)}
        </Button>
      )}
    </Flex>
  );
};
