import { Statistic, type StatisticProps } from 'antd';
import { formatAmount } from '../utils/numberUtils';

interface AmountStatisticProps extends Omit<StatisticProps, 'value' | 'suffix' | 'formatter'> {
  value?: number | null;
  /** El importe no se pudo cargar: se muestra un guion en vez de 0 €. */
  unavailable?: boolean;
}

/** `Statistic` de antd con un importe en euros, en el mismo formato que el resto de la app. */
export const AmountStatistic: React.FC<AmountStatisticProps> = ({
  value,
  unavailable = false,
  ...props
}) => (
  <Statistic
    {...props}
    value={value ?? 0}
    formatter={() => (unavailable ? '–' : formatAmount(value))}
  />
);
