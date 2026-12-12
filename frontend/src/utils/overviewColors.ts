// Colores de cada concepto del resumen: las tarjetas y los gráficos usan siempre el mismo color
// para ingresos, gastos, ahorro, etc.
export const OVERVIEW_COLORS = {
  income: '#52c41a',
  expense: '#ff4d4f',
  // Lo apartado en fondos para gastos (facturas)
  provision: '#fa8c16',
  saving: '#1677ff',
  savingsRate: '#722ed1',
  remainder: '#722ed1',
  billsFund: '#722ed1',
  // Importes negativos: remanente en negativo, fondo con saldo negativo...
  negative: '#f5222d',
} as const;

// Color de cada estado del gasto frente al presupuesto (ver `budgetStatus`)
export const BUDGET_COLORS = {
  within: '#52c41a',
  warning: '#faad14',
  over: '#f5222d',
  noBudget: '#bfbfbf',
} as const;

// Desviación de lo gastado frente al plan (ver `planDeviation`); `within` usa el color del texto
export const PLAN_DEVIATION_COLORS = {
  over: '#f5222d',
  warning: '#d46b08',
  below: '#1677ff',
  within: undefined,
} as const;

// Variación frente al mes anterior: buena, mala o sin cambio
export const CHANGE_COLORS = {
  good: '#52c41a',
  bad: '#f5222d',
  neutral: 'rgba(0, 0, 0, 0.45)',
} as const;
