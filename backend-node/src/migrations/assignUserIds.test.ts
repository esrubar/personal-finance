import mongoose, { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CategoryModel } from '../category/categoryModel';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeModel } from '../income/incomeModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import { TagModel } from '../tag/tagModel';
import {
  assignUserIds,
  CollectionReport,
  dropOldIndexes,
  DuplicateUserNamesError,
  OWNED_COLLECTIONS,
} from './assignUserIds';

const db = () => mongoose.connection.db!;

/** Documento como los que se guardaban antes de `userId`. */
const legacy = (createdBy?: string, extra: object = {}) => ({
  name: 'Antiguo',
  auditable: { createdBy, updatedBy: createdBy },
  ...extra,
});

/** Valores distintos en los índices únicos: mientras falta `userId`, no separa a los usuarios. */
const distinct = (value: string) => ({ nameKey: value, categoryId: value });

const insertUser = async (name: string) =>
  (await db().collection('users').insertOne({ name })).insertedId;

const userIdsIn = async (collection: string) =>
  (await db().collection(collection).find().sort({ _id: 1 }).toArray()).map((doc) => doc.userId);

const reportOf = (reports: CollectionReport[], collection: string) =>
  reports.find((report) => report.collection === collection);

it('incluye las colecciones de todos los modelos con userId', () => {
  const withUserId = Object.values(mongoose.models)
    .filter((model) => model.schema.path('userId'))
    .map((model) => model.collection.name);

  expect(withUserId).toHaveLength(7);
  expect([...OWNED_COLLECTIONS].sort()).toEqual(withUserId.sort());
  expect(withUserId).toEqual(
    expect.arrayContaining(
      [
        CategoryModel,
        CategoryBudgetModel,
        ExpenseModel,
        IncomeModel,
        SavingEntryModel,
        SavingProjectModel,
        TagModel,
      ].map((model) => model.collection.name),
    ),
  );
});

describe('assignUserIds', () => {
  let alice: Types.ObjectId;
  let bob: Types.ObjectId;

  // `users.name` puede tener ya el índice único: estos tests necesitan poder repetir nombres
  beforeEach(async () => {
    await db()
      .collection('users')
      .dropIndexes()
      .catch(() => {});
    alice = await insertUser('alice');
    bob = await insertUser('bob');
  });

  it('asigna cada documento de las 7 colecciones al usuario con ese nombre', async () => {
    for (const name of OWNED_COLLECTIONS) {
      await db()
        .collection(name)
        .insertMany([legacy('alice', distinct('a')), legacy('bob', distinct('b'))]);
    }

    const reports = await assignUserIds(db(), { dryRun: false });

    expect(reports).toHaveLength(7);
    for (const name of OWNED_COLLECTIONS) {
      expect(await userIdsIn(name)).toEqual([alice, bob]);
      expect(reportOf(reports, name)).toEqual({
        collection: name,
        total: 2,
        assigned: [
          { name: 'alice', count: 1 },
          { name: 'bob', count: 1 },
        ],
        orphans: [],
      });
    }
  });

  it('en modo de prueba informa de lo mismo pero no escribe', async () => {
    await db().collection('expenses').insertOne(legacy('alice'));

    const dry = await assignUserIds(db(), { dryRun: true });

    expect(await userIdsIn('expenses')).toEqual([undefined]);
    expect(await assignUserIds(db(), { dryRun: false })).toEqual(dry);
  });

  it('al repetirla solo toca los documentos nuevos sin userId', async () => {
    await db().collection('expenses').insertOne(legacy('alice'));
    await assignUserIds(db(), { dryRun: false });
    // Creado por la versión anterior entre la migración y el despliegue
    await db().collection('expenses').insertOne(legacy('bob'));

    const second = await assignUserIds(db(), { dryRun: false });
    const third = await assignUserIds(db(), { dryRun: false });

    expect(reportOf(second, 'expenses')?.assigned).toEqual([{ name: 'bob', count: 1 }]);
    expect(reportOf(third, 'expenses')?.assigned).toEqual([]);
    expect(await userIdsIn('expenses')).toEqual([alice, bob]);
  });

  it('no cambia un userId ya asignado aunque el nombre sea ahora de otro usuario', async () => {
    await db()
      .collection('expenses')
      .insertOne(legacy('alice', { userId: bob }));

    await assignUserIds(db(), { dryRun: false });

    expect(await userIdsIn('expenses')).toEqual([bob]);
  });

  it('informa de los documentos sin usuario y no los toca', async () => {
    await db()
      .collection('incomes')
      .insertMany([legacy('carol'), legacy('carol'), { amount: 1 }, legacy('alice')]);

    const reports = await assignUserIds(db(), { dryRun: false });

    expect(reportOf(reports, 'incomes')).toMatchObject({
      total: 4,
      assigned: [{ name: 'alice', count: 1 }],
      orphans: [
        { name: null, count: 1 },
        { name: 'carol', count: 2 },
      ],
    });
    expect(await userIdsIn('incomes')).toEqual([undefined, undefined, undefined, alice]);
  });

  it('distingue mayúsculas: "Alice" no es "alice"', async () => {
    await db().collection('expenses').insertOne(legacy('Alice'));

    const reports = await assignUserIds(db(), { dryRun: false });

    expect(reportOf(reports, 'expenses')?.orphans).toEqual([{ name: 'Alice', count: 1 }]);
  });

  it('si hay usuarios con el mismo nombre se detiene sin escribir nada', async () => {
    await insertUser('alice');
    await db()
      .collection('categories')
      .insertMany([legacy('bob'), legacy('alice')]);

    const error = await assignUserIds(db(), { dryRun: false }).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(DuplicateUserNamesError);
    expect((error as Error).message).toContain('alice');
    expect(await userIdsIn('categories')).toEqual([undefined, undefined]);
  });
});

describe('dropOldIndexes', () => {
  const tags = () => db().collection('tags');
  const indexKeys = async () => (await tags().indexes()).map((index) => index.key);

  const OLD_KEY = { 'auditable.createdBy': 1, nameKey: 1 } as const;
  const NEW_KEY = { userId: 1, nameKey: 1 };

  beforeEach(async () => {
    await TagModel.init();
    await tags().createIndex(OLD_KEY, { unique: true });
  });
  afterEach(async () => {
    await tags().dropIndexes();
    await TagModel.createIndexes();
  });

  it('borra el índice por nombre si ya existe el de userId, y conserva este', async () => {
    const reports = await dropOldIndexes(db(), { dryRun: false });

    expect(reports).toEqual([
      { collection: 'tags', index: 'auditable.createdBy_1_nameKey_1', status: 'dropped' },
    ]);
    expect(await indexKeys()).toEqual([{ _id: 1 }, NEW_KEY]);
    expect(await dropOldIndexes(db(), { dryRun: false })).toEqual([]);
  });

  it('en modo de prueba no borra nada', async () => {
    const reports = await dropOldIndexes(db(), { dryRun: true });

    expect(reports).toMatchObject([{ status: 'dropped' }]);
    expect(await indexKeys()).toContainEqual(OLD_KEY);
  });

  it('no borra el antiguo si falta el nuevo: el tag se quedaría sin índice único', async () => {
    await tags().dropIndex('userId_1_nameKey_1');

    const reports = await dropOldIndexes(db(), { dryRun: false });

    expect(reports).toMatchObject([{ status: 'kept' }]);
    expect(await indexKeys()).toContainEqual(OLD_KEY);
  });

  it('borra el índice de texto de los gastos sobre el nombre del dueño', async () => {
    await db().collection('expenses').createIndex({ 'auditable.createdBy': 'text' });

    const reports = await dropOldIndexes(db(), { dryRun: false });

    expect(reports).toContainEqual({
      collection: 'expenses',
      index: 'auditable.createdBy_text',
      status: 'dropped',
    });
    const names = (await db().collection('expenses').indexes()).map((index) => index.name);
    expect(names).not.toContain('auditable.createdBy_text');
  });

  describe('índice de texto único de los nombres de usuario', () => {
    const users = () => db().collection('users');
    const nameText = (status: string) => ({ collection: 'users', index: 'name_text', status });

    beforeEach(async () => {
      await users().createIndex({ name: 'text' }, { unique: true });
    });
    afterEach(async () => {
      await users().dropIndexes();
    });

    it('lo borra si existe el índice único normal, y ya se pueden compartir palabras', async () => {
      await users().createIndex({ name: 1 }, { unique: true });
      await insertUser('Ana García');
      await expect(insertUser('Ana López')).rejects.toMatchObject({ code: 11000 });

      expect(await dropOldIndexes(db(), { dryRun: false })).toContainEqual(nameText('dropped'));

      await expect(insertUser('Ana López')).resolves.toBeDefined();
      await expect(insertUser('Ana López')).rejects.toMatchObject({ code: 11000 });
    });

    it('no lo borra si falta el índice único normal', async () => {
      await users()
        .dropIndex('name_1')
        .catch(() => {});

      expect(await dropOldIndexes(db(), { dryRun: false })).toContainEqual(nameText('kept'));
    });
  });
});
