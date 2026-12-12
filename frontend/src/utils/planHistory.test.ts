import type { CategoryHistory } from '../models/monthlyPlan';
import {
  isContributionShort,
  planDeviation,
  releasableAmount,
  suggestedAmount,
  unplannedCategories,
} from './planHistory';

/** Histórico con `[previsto, gastado]` de cada mes, del más antiguo al más reciente. */
const history = (months: [number | null, number][], categoryId = 'c1'): CategoryHistory => ({
  categoryId,
  average: months.reduce((sum, [, spent]) => sum + spent, 0) / months.length,
  months: months.map(([planned, spent]) => ({ planned, spent })),
});

describe('planDeviation', () => {
  it.each<[string, [number | null, number][], string]>([
    [
      'justo un 10 % por encima',
      [
        [100, 100],
        [100, 100],
        [100, 110],
      ],
      'within',
    ],
    [
      'más de un 10 % por encima',
      [
        [100, 100],
        [100, 100],
        [100, 110.01],
      ],
      'warning',
    ],
    [
      'justo un 25 % por encima',
      [
        [100, 100],
        [100, 100],
        [100, 125],
      ],
      'warning',
    ],
    [
      'más de un 25 % por encima',
      [
        [100, 100],
        [100, 100],
        [100, 125.01],
      ],
      'over',
    ],
    [
      'por encima solo en meses anteriores',
      [
        [100, 200],
        [100, 200],
        [100, 100],
      ],
      'within',
    ],
    [
      'gasto con 0 € previstos',
      [
        [0, 0],
        [0, 0],
        [0, 5],
      ],
      'over',
    ],
    [
      'más de un 25 % por debajo los 3 meses',
      [
        [100, 74],
        [100, 50],
        [100, 0],
      ],
      'below',
    ],
    [
      'justo un 25 % por debajo un mes',
      [
        [100, 75],
        [100, 50],
        [100, 50],
      ],
      'within',
    ],
    [
      'por debajo, con un mes sin plan',
      [
        [null, 0],
        [100, 50],
        [100, 50],
      ],
      'within',
    ],
    [
      'sin plan el último mes',
      [
        [100, 100],
        [100, 100],
        [null, 500],
      ],
      'within',
    ],
    ['sin meses', [], 'within'],
  ])('%s', (_, months, expected) => {
    expect(planDeviation(history(months))).toBe(expected);
  });
});

describe('suggestedAmount', () => {
  it.each([
    [57.3, 58],
    [58, 58],
    [0, 0],
    [-4.5, 0],
  ])('%s -> %s', (average, expected) => {
    expect(suggestedAmount({ average })).toBe(expected);
  });
});

describe('isContributionShort', () => {
  it.each([
    [150, true],
    [179.99, true],
    [180, false],
    [200, false],
  ])('con una media de 180 €, aportar %s -> %s', (amount, expected) => {
    expect(isContributionShort(amount, { projectId: 'p1', average: 180, monthCount: 12 })).toBe(
      expected
    );
  });
});

describe('releasableAmount', () => {
  const byCategory = new Map(
    [
      history(
        [
          [100, 50],
          [100, 50],
          [100, 50],
        ],
        'ocio'
      ),
      history(
        [
          [80, 75],
          [80, 75],
          [80, 75],
        ],
        'gasolina'
      ),
    ].map((h) => [h.categoryId, h])
  );

  it('suma solo las categorías que siempre se quedan por debajo', () => {
    const budgets = [
      { categoryId: 'ocio', amount: 100 },
      { categoryId: 'gasolina', amount: 80 },
      { categoryId: 'sin histórico', amount: 40 },
    ];
    expect(releasableAmount(budgets, byCategory)).toBe(50);
  });

  it('es 0 si la línea ya está por debajo de la media', () => {
    expect(releasableAmount([{ categoryId: 'ocio', amount: 20 }], byCategory)).toBe(0);
  });
});

describe('unplannedCategories', () => {
  it('devuelve las que tienen gasto y no están en el plan, de mayor a menor media', () => {
    const categories = [
      history([[null, 10]], 'farmacia'),
      history([[null, 90]], 'ropa'),
      history([[50, 50]], 'compra'),
      history([[50, 0]], 'sin gasto'),
    ];

    const result = unplannedCategories([{ categoryId: 'compra', amount: 50 }], categories);

    expect(result.map((c) => c.categoryId)).toEqual(['ropa', 'farmacia']);
  });
});
