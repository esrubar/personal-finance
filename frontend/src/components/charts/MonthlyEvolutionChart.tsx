import React, { useEffect, useMemo, useRef } from 'react';
import { Empty } from 'antd';
import { DualAxes } from '@ant-design/charts';
import type { Evolution } from '../../models/overview';
import {
  buildEvolutionData,
  formatPercent,
  SERIES_LABELS,
  type EvolutionColumn,
  type EvolutionSavingsRate,
} from '../../utils/evolutionChart';
import { formatAmount, formatAxisAmount } from '../../utils/numberUtils';
import { OVERVIEW_COLORS } from '../../utils/overviewColors';

// Opacidad de las barras de los meses que no están seleccionados
const DIMMED_OPACITY = 0.55;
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
  const { columns, savingsRate } = useMemo(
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

  // Barras en euros (eje izquierdo) y tasa de ahorro en % (eje derecho): DualAxes da a cada
  // serie su propia escala Y. La línea y sus puntos comparten la suya
  const rateScale = { y: { domain: [0, Math.max(100, ...savingsRate.map((r) => r.value))] } };

  const config = {
    xField: 'month',
    scale: {
      color: {
        domain: [
          SERIES_LABELS.income,
          SERIES_LABELS.expense,
          SERIES_LABELS.provision,
          SERIES_LABELS.saving,
          SERIES_LABELS.savingsRate,
        ],
        range: [
          OVERVIEW_COLORS.income,
          OVERVIEW_COLORS.expense,
          OVERVIEW_COLORS.provision,
          OVERVIEW_COLORS.saving,
          OVERVIEW_COLORS.savingsRate,
        ],
      },
    },
    children: [
      {
        type: 'interval',
        data: columns,
        yField: 'value',
        colorField: 'series',
        // Una barra por grupo (ingresos, gasto total, ahorro); dentro del gasto total se apilan
        // los gastos y lo apartado para facturas
        seriesField: 'group',
        // La leyenda va en una serie: en el nivel superior DualAxes sustituye los `colorField`
        legend: {
          color: {
            position: 'top',
            itemMarker: (label: string) =>
              label === SERIES_LABELS.savingsRate ? 'hyphen' : 'square',
          },
        },
        transform: [{ type: 'stackY', groupBy: ['x', 'series'] }, { type: 'dodgeX' }],
        axis: { y: { labelFormatter: (v: number) => formatAxisAmount(v) } },
        style: {
          cursor: 'pointer',
          fillOpacity: (d: EvolutionColumn) => (isSelected(d) ? 1 : DIMMED_OPACITY),
        },
        tooltip: {
          items: [(d: EvolutionColumn) => ({ name: d.series, value: formatAmount(d.value) })],
        },
      },
      {
        type: 'line',
        data: savingsRate,
        yField: 'value',
        colorField: () => SERIES_LABELS.savingsRate,
        scale: rateScale,
        axis: {
          y: { position: 'right', labelFormatter: (v: number) => formatPercent(v), grid: false },
        },
        // La línea no recibe el ratón: si no, tapa las barras y se queda con sus clics
        style: { lineWidth: 2, pointerEvents: 'none' },
        tooltip: {
          items: [
            (d: EvolutionSavingsRate) => ({
              name: SERIES_LABELS.savingsRate,
              value: formatPercent(d.value),
            }),
          ],
        },
      },
      // Puntos de la línea como marca aparte (con sus propios datos): la opción `point` de la
      // línea crea una marca sin datos dentro de DualAxes y G2 falla al pintarla
      {
        type: 'point',
        data: savingsRate,
        yField: 'value',
        colorField: () => SERIES_LABELS.savingsRate,
        sizeField: (d: EvolutionSavingsRate) => (isSelected(d) ? 5 : 3),
        shapeField: 'point',
        // El tamaño se usa tal cual (en píxeles), sin escalar
        scale: { ...rateScale, size: { type: 'identity' } },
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
