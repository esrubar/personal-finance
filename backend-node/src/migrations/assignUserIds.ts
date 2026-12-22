import { mongo, Types } from 'mongoose';

/*
 * Migración de la propiedad de los datos: del nombre del usuario a su `_id` (issue #19).
 *
 * Antes el dueño de un documento era el nombre guardado en `auditable.createdBy`. Ahora es `userId`.
 * Se rellena buscando el usuario que tiene ese nombre. Es idempotente: solo toca los documentos que
 * aún no tienen `userId`, así que se puede ejecutar antes y después de desplegar.
 *
 * Trabaja con las colecciones por su nombre, sin importar los modelos: al conectar, mongoose crea
 * los índices de los modelos cargados, y eso escribiría en la base de datos en el modo de prueba.
 */

export const OWNED_COLLECTIONS = [
  'categories',
  'categorybudgets',
  'expenses',
  'incomes',
  'savingentries',
  'savingprojects',
  'tags',
] as const;

const OLD_OWNER_FIELD = 'auditable.createdBy';

/** Documentos sin migrar: sin el campo o con `null`. */
const WITHOUT_USER_ID = { userId: null };

export interface OwnerCount {
  /** Nombre en `auditable.createdBy`; `null` si el documento no lo tiene. */
  name: string | null;
  count: number;
}

export interface CollectionReport {
  collection: string;
  total: number;
  /** Documentos asignados (o que se asignarían en modo de prueba), por usuario. */
  assigned: OwnerCount[];
  /** Documentos cuyo nombre no es de ningún usuario: no se tocan. */
  orphans: OwnerCount[];
}

/** Hay usuarios con el mismo nombre: no se puede saber de cuál es cada documento. */
export class DuplicateUserNamesError extends Error {
  constructor(public readonly names: string[]) {
    super(
      `Hay más de un usuario con el mismo nombre: ${names.join(', ')}. ` +
        'Cambia los nombres repetidos antes de migrar. No se ha escrito nada.',
    );
  }
}

/** Id de cada usuario por su nombre; si algún nombre se repite, lanza `DuplicateUserNamesError`. */
const getUserIdsByName = async (db: mongo.Db): Promise<Map<string, Types.ObjectId>> => {
  const users = await db
    .collection('users')
    .find({}, { projection: { name: 1 } })
    .toArray();
  const ids = new Map<string, Types.ObjectId>();
  const repeated = new Set<string>();
  for (const { _id, name } of users) {
    if (ids.has(name)) repeated.add(name);
    ids.set(name, _id);
  }
  if (repeated.size > 0) throw new DuplicateUserNamesError([...repeated]);
  return ids;
};

/**
 * Rellena `userId` en los documentos que no lo tienen a partir de `auditable.createdBy`. Con
 * `dryRun` solo cuenta lo que cambiaría, sin escribir nada.
 */
export const assignUserIds = async (
  db: mongo.Db,
  { dryRun }: { dryRun: boolean },
): Promise<CollectionReport[]> => {
  const userIds = await getUserIdsByName(db);
  const reports: CollectionReport[] = [];

  for (const name of OWNED_COLLECTIONS) {
    const collection = db.collection(name);
    const owners = await collection
      .aggregate<{ _id: string | null; count: number }>([
        { $match: WITHOUT_USER_ID },
        { $group: { _id: `$${OLD_OWNER_FIELD}`, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ])
      .toArray();

    const report: CollectionReport = {
      collection: name,
      total: await collection.countDocuments(),
      assigned: [],
      orphans: [],
    };
    for (const { _id: owner, count } of owners) {
      const userId = owner === null ? undefined : userIds.get(owner);
      if (!userId) {
        report.orphans.push({ name: owner, count });
        continue;
      }
      if (dryRun) {
        report.assigned.push({ name: owner, count });
        continue;
      }
      const { modifiedCount } = await collection.updateMany(
        { ...WITHOUT_USER_ID, [OLD_OWNER_FIELD]: owner },
        { $set: { userId } },
      );
      report.assigned.push({ name: owner, count: modifiedCount });
    }
    reports.push(report);
  }
  return reports;
};

export interface OldIndexReport {
  collection: string;
  index: string;
  /**
   * `dropped`: borrado (o se borraría en modo de prueba). `kept`: no se borra porque aún no existe
   * el índice que lo sustituye, que crea la aplicación al arrancar.
   */
  status: 'dropped' | 'kept';
}

/** Índices de una colección; ninguno si la colección no existe. */
const listIndexes = async (db: mongo.Db, name: string) =>
  (await db.listCollections({ name }).hasNext()) ? db.collection(name).indexes() : [];

/** Campos de un índice en orden, con el dueño antiguo cambiado por `userId`, para compararlos. */
const indexSignature = (key: mongo.IndexDescriptionInfo['key']) =>
  JSON.stringify(
    Object.entries(key).map(([field, order]) => [
      field === OLD_OWNER_FIELD ? 'userId' : field,
      order,
    ]),
  );

/** Indica si es un índice de texto solo sobre ese campo (en `key` no aparece, sino en `weights`). */
const isTextIndexOn = ({ weights }: mongo.IndexDescriptionInfo, field: string) =>
  weights !== undefined && Object.keys(weights).join() === field;

/**
 * Borra los índices que ya no se usan y que mongoose no quita al cambiar los modelos. Se ejecuta
 * después de desplegar: los que tienen sustituto solo se borran si este ya existe.
 *
 * - Los que empiezan por `auditable.createdBy`. Los únicos impedirían repetir un tag o un
 *   presupuesto entre quien tenía un nombre y quien lo use después.
 * - El de texto sobre `auditable.createdBy` en los gastos, que no usa ninguna consulta.
 * - El de texto y único sobre `users.name`: compara palabras sueltas, así que impide registrar
 *   "Ana López" si ya existe "Ana García". Lo sustituye el índice único normal de `name`.
 */
export const dropOldIndexes = async (
  db: mongo.Db,
  { dryRun }: { dryRun: boolean },
): Promise<OldIndexReport[]> => {
  const reports: OldIndexReport[] = [];

  const drop = async (collection: string, index: string, replaced: boolean) => {
    if (replaced && !dryRun) await db.collection(collection).dropIndex(index);
    reports.push({ collection, index, status: replaced ? 'dropped' : 'kept' });
  };

  for (const name of OWNED_COLLECTIONS) {
    const indexes = await listIndexes(db, name);
    const isOld = ({ key }: { key: object }) => OLD_OWNER_FIELD in key;
    const current = new Set(indexes.filter((i) => !isOld(i)).map((i) => indexSignature(i.key)));

    for (const index of indexes) {
      if (isOld(index)) await drop(name, index.name!, current.has(indexSignature(index.key)));
      else if (isTextIndexOn(index, OLD_OWNER_FIELD)) await drop(name, index.name!, true);
    }
  }

  const userIndexes = await listIndexes(db, 'users');
  const hasUniqueName = userIndexes.some(
    ({ key, unique }) => unique && JSON.stringify(key) === JSON.stringify({ name: 1 }),
  );
  for (const index of userIndexes) {
    if (isTextIndexOn(index, 'name')) await drop('users', index.name!, hasUniqueName);
  }
  return reports;
};
