import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { assertOwnCategories, assertOwnCategory, readCategoryId } from './categoryOwnership';
import { BadRequestError } from '../errors/errors';
import { OTHER_USER, USER, createCategory } from '../../test/helpers';

const notFound = new BadRequestError('La categoría no existe');

describe('readCategoryId', () => {
  it('lee category._id o category directamente', () => {
    const id = new Types.ObjectId();

    expect(readCategoryId({ category: { _id: id.toString(), name: '' } })).toBe(id.toString());
    expect(readCategoryId({ category: id.toString() })).toBe(id.toString());
    expect(readCategoryId({ category: id })).toEqual(id);
    expect(readCategoryId({})).toBeUndefined();
  });
});

describe('assertOwnCategories', () => {
  it('acepta categorías propias, aunque se repitan, y devuelve sus ids en orden', async () => {
    const food = (await createCategory('Comida'))._id.toString();
    const home = (await createCategory('Casa'))._id.toString();

    await expect(
      assertOwnCategories([new Types.ObjectId(food), home, food], USER),
    ).resolves.toEqual([food, home, food]);
    await expect(assertOwnCategory(home, USER)).resolves.toBe(home);
  });

  it('acepta una lista vacía', async () => {
    await expect(assertOwnCategories([], USER)).resolves.toEqual([]);
  });

  it('rechaza una categoría de otro usuario aunque las demás sean propias', async () => {
    const own = await createCategory('Comida');
    const other = await createCategory('Comida', OTHER_USER);

    await expect(assertOwnCategories([own._id, other._id], USER)).rejects.toEqual(notFound);
  });

  it('rechaza una categoría que no existe', async () => {
    await expect(assertOwnCategory(new Types.ObjectId(), USER)).rejects.toEqual(notFound);
  });

  it.each([
    ['vacía', undefined],
    ['nula', null],
    ['cadena vacía', ''],
    ['id mal formado', 'abc'],
    ['objeto', { $ne: null }],
    ['número', 123],
  ])('rechaza una categoría %s', async (_, id) => {
    await expect(assertOwnCategory(id, USER)).rejects.toEqual(notFound);
  });
});
