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

// Estado del gasto frente al presupuesto
export const BUDGET_COLORS = {
  withinBudget: '#1677ff',
  warning: '#faad14',
  overBudget: '#f5222d',
} as const;
