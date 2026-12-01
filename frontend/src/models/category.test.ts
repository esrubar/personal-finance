import { categoriesForType, type Category } from './category';

const categories: Category[] = [
  { _id: 'food', name: 'Comida', type: 'expense', isEnabled: true },
  { _id: 'salary', name: 'Nómina', type: 'income', isEnabled: true },
  { _id: 'trips', name: 'Viajes', isEnabled: true },
];

describe('categoriesForType', () => {
  it('devuelve las del tipo pedido y las que no tienen tipo', () => {
    expect(categoriesForType(categories, 'expense').map((c) => c._id)).toEqual(['food', 'trips']);
    expect(categoriesForType(categories, 'income').map((c) => c._id)).toEqual(['salary', 'trips']);
  });

  it('mantiene la categoría indicada aunque sea del otro tipo', () => {
    expect(categoriesForType(categories, 'expense', 'salary').map((c) => c._id)).toEqual([
      'food',
      'salary',
      'trips',
    ]);
  });
});
