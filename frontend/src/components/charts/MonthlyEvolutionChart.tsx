import React, { useEffect, useMemo, useRef } from 'react';
import { Empty } from 'antd';
import { DualAxes } from '@ant-design/charts';
import type { Evolution } from '../../models/overview';
import {
  amountDomain,
  buildEvolutionData,
  formatEuro,
  SERIES_LABELS,
  type EvolutionBalance,
  type EvolutionColumn,
} from '../../utils/evolutionChart';

const COLORS = { income: '#52c41a', expense: '#ff4d4f', balance: '#1677ff' };
// Opacidad de las barras de los meses que no están seleccionados
const DIMMED_OPACITY = 0.35;
interface MonthlyEvolutionChartProps {
  evolution: Evolution[];
  year: number;
  // Mes seleccionado en la página (1-12)
  selectedMonth: number;
  onSelectMonth: (month: number) => void;
  height?: number;
}

export const MonthlyEvolutionChart: React.FC<MonthlyEvolutionChartProps> = ({
  evolution,
  year,
  selectedMonth,
  onSelectMonth,
  height = 300,
}) => {
  const { columns, balance } = useMemo(
    () => buildEvolutionData(evolution, year),
    [evolution, year]
  );

  // El listener del clic se registra una sola vez (onReady): lee siempre el callback actual
  const onSelectMonthRef = useRef(onSelectMonth);
  useEffect(() => {
    onSelectMonthRef.current = onSelectMonth;
  }, [onSelectMonth]);

  if (columns.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Sin datos para este año" />;
  }

  const isSelected = (d: { monthNumber: number }) => d.monthNumber === selectedMonth;

  // DualAxes da a cada serie su propia escala Y; con el mismo dominio en todas, barras y línea
  // comparten eje (todo son euros y se comparan entre sí)
  const yScale = { y: { domain: amountDomain(columns, balance), nice: true } };

  const config = {
    xField: 'month',
    scale: {
      color: {
        domain: [SERIES_LABELS.income, SERIES_LABELS.expense, SERIES_LABELS.balance],
        range: [COLORS.income, COLORS.expense, COLORS.balance],
      },
    },
    children: [
      {
        type: 'interval',
        data: columns,
        yField: 'value',
        colorField: 'series',
        // La leyenda va en una serie: en el nivel superior DualAxes sustituye los `colorField`
        legend: {
          color: {
            position: 'top',
            itemMarker: (label: string) => (label === SERIES_LABELS.balance ? 'hyphen' : 'square'),
          },
        },
        transform: [{ type: 'dodgeX' }],
        scale: yScale,
        axis: { y: { labelFormatter: (v: number) => formatEuro(v) } },
        style: {
          radiusTopLeft: 4,
          radiusTopRight: 4,
          cursor: 'pointer',
          fillOpacity: (d: EvolutionColumn) => (isSelected(d) ? 1 : DIMMED_OPACITY),
        },
        tooltip: {
          items: [(d: EvolutionColumn) => ({ name: d.series, value: formatEuro(d.value) })],
        },
      },
      {
        type: 'line',
        data: balance,
        yField: 'value',
        colorField: () => SERIES_LABELS.balance,
        scale: yScale,
        axis: { y: false },
        // La línea no recibe el ratón: si no, tapa las barras y se queda con sus clics
        style: { lineWidth: 2, pointerEvents: 'none' },
        tooltip: {
          items: [
            (d: EvolutionBalance) => ({ name: SERIES_LABELS.balance, value: formatEuro(d.value) }),
          ],
        },
      },
      // Puntos de la línea como marca aparte (con sus propios datos): la opción `point` de la
      // línea crea una marca sin datos dentro de DualAxes y G2 falla al pintarla
      {
        type: 'point',
        data: balance,
        yField: 'value',
        colorField: () => SERIES_LABELS.balance,
        sizeField: (d: EvolutionBalance) => (isSelected(d) ? 5 : 3),
        shapeField: 'point',
        // El tamaño se usa tal cual (en píxeles), sin escalar
        scale: { ...yScale, size: { type: 'identity' } },
        // Sin leyenda de tamaños
        legend: { size: false },
        axis: { y: false },
        style: { cursor: 'pointer' },
        tooltip: false,
      },
    ],
    // Clic en una barra o punto: la página pasa a ese mes. El gráfico emite `click` (no
    // `element:click`) con el dato del elemento pulsado. onReady se llama en cada actualización:
    // el listener se registra una sola vez por instancia del gráfico
    onReady: (chart: ChartInstance) => {
      if (chartsWithListener.has(chart)) return;
      chartsWithListener.add(chart);
      chart.on('click', (e) => {
        const monthNumber = e?.data?.data?.monthNumber;
        if (typeof monthNumber === 'number') onSelectMonthRef.current(monthNumber);
      });
    },
  };

  return <DualAxes {...config} height={height} />;
};

interface ChartClickEvent {
  data?: { data?: { monthNumber?: number } };
}

interface ChartInstance {
  on: (event: string, cb: (e?: ChartClickEvent) => void) => void;
}

const chartsWithListener = new WeakSet<ChartInstance>();
