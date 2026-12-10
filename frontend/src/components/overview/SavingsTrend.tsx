import React from 'react';
import { Typography } from 'antd';
import type { SavingsBalancePoint } from '../../models/overview';
import { formatAmount } from '../../utils/numberUtils';
import { CHANGE_COLORS, OVERVIEW_COLORS } from '../../utils/overviewColors';

const { Text } = Typography;

const WIDTH = 300;
const HEIGHT = 48;
// Margen para que los puntos de los extremos no se corten
const PADDING = 4;

interface SavingsTrendProps {
  history: SavingsBalancePoint[];
}

/**
 * Minigráfico con el saldo ahorrado al final de cada mes y lo que ha cambiado en el periodo. Cada
 * punto lleva su mes y saldo como tooltip nativo.
 */
export const SavingsTrend: React.FC<SavingsTrendProps> = ({ history }) => {
  if (history.length < 2) return null;

  const balances = history.map((p) => p.balance);
  const min = Math.min(...balances);
  const max = Math.max(...balances);
  const range = max - min || 1;
  const x = (i: number) => PADDING + (i / (history.length - 1)) * (WIDTH - 2 * PADDING);
  const y = (balance: number) =>
    max === min ? HEIGHT / 2 : PADDING + (1 - (balance - min) / range) * (HEIGHT - 2 * PADDING);
  const points = history.map((p, i) => `${x(i)},${y(p.balance)}`).join(' ');
  const area = `${x(0)},${HEIGHT} ${points} ${x(history.length - 1)},${HEIGHT}`;

  const first = history[0];
  const change = balances[balances.length - 1] - first.balance;
  const changeColor =
    change > 0 ? CHANGE_COLORS.good : change < 0 ? CHANGE_COLORS.bad : CHANGE_COLORS.neutral;
  const sign = change > 0 ? '+' : change < 0 ? '−' : '';

  return (
    <div style={styles.container}>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        width="100%"
        height={HEIGHT}
        role="img"
        aria-label="Saldo ahorrado al final de cada mes"
      >
        <polygon points={area} fill={OVERVIEW_COLORS.saving} fillOpacity={0.12} />
        <polyline
          points={points}
          fill="none"
          stroke={OVERVIEW_COLORS.saving}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
        {history.map((p, i) => (
          <circle
            key={`${p.year}-${p.monthNumber}`}
            cx={x(i)}
            cy={y(p.balance)}
            r={i === history.length - 1 ? 3 : 2}
            fill={OVERVIEW_COLORS.saving}
          >
            <title>{`${p.month} ${p.year}: ${formatAmount(p.balance)}€`}</title>
          </circle>
        ))}
      </svg>
      <Text style={{ ...styles.caption, color: changeColor }}>
        {sign}
        {formatAmount(Math.abs(change))}€ since {first.month} {first.year}
      </Text>
    </div>
  );
};

const styles = {
  container: {
    marginTop: 8,
  },
  caption: {
    fontSize: '12px',
  },
};
