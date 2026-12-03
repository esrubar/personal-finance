import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { deleteCategory, updateCategory } from './categoryService';
import { CategoryModel } from './categoryModel';
import { OTHER_USER, USER, createCategory } from '../../test/helpers';

const findCategory = (id: Types.ObjectId) => CategoryModel.findById(id).lean();

describe('updateCategory', () => {
  it('actualiza una categoría propia', async () => {
    const category = await createCategory('Comida');

    const updated = await updateCategory(
      category._id.toString(),
      { name: 'Supermercado', isEnabled: false },
      USER,
    );

    expect(updated.name).toBe('Supermercado');
    expect(await findCategory(category._id)).toMatchObject({
      name: 'Supermercado',
      isEnabled: false,
    });
  });

  it('rechaza una categoría de otro usuario y no la modifica', async () => {
    const category = await createCategory('Comida', OTHER_USER);
    const before = await findCategory(category._id);

    await expect(
      updateCategory(category._id.toString(), { name: 'Robada' }, USER),
    ).rejects.toMatchObject({ status: 403 });

    expect(await findCategory(category._id)).toEqual(before);
  });

  it('responde 404 si la categoría no existe', async () => {
    await expect(
      updateCategory(new Types.ObjectId().toString(), { name: 'Nada' }, USER),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('ignora el auditable que envía el cliente', async () => {
    const category = await createCategory('Comida');

    await updateCategory(
      category._id.toString(),
      {
        name: 'Supermercado',
        auditable: {
          createdBy: OTHER_USER,
          updatedBy: OTHER_USER,
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
        'auditable.createdBy': OTHER_USER,
      },
      USER,
    );

    const saved = await findCategory(category._id);
    expect(saved?.name).toBe('Supermercado');
    expect(saved?.auditable).toMatchObject({
      createdBy: USER,
      updatedBy: USER,
      createdAt: category.auditable.createdAt,
    });
  });

  it('ignora el _id que envía el cliente', async () => {
    const category = await createCategory('Comida');

    await updateCategory(
      category._id.toString(),
      { _id: new Types.ObjectId().toString(), name: 'Supermercado' },
      USER,
    );

    expect((await findCategory(category._id))?.name).toBe('Supermercado');
  });
});

describe('deleteCategory', () => {
  it('borra una categoría propia', async () => {
    const category = await createCategory();

    await deleteCategory(category._id.toString(), USER);

    expect(await findCategory(category._id)).toBeNull();
  });

  it('rechaza una categoría de otro usuario y no la borra', async () => {
    const category = await createCategory('Comida', OTHER_USER);
    const before = await findCategory(category._id);

    await expect(deleteCategory(category._id.toString(), USER)).rejects.toMatchObject({
      status: 403,
    });

    expect(await findCategory(category._id)).toEqual(before);
  });

  it('responde 404 si la categoría no existe', async () => {
    await expect(deleteCategory(new Types.ObjectId().toString(), USER)).rejects.toMatchObject({
      status: 404,
    });
  });
});
