/**
 * Rellena `userId` en los datos creados cuando el dueño era el nombre del usuario. Ver
 * `src/migrations/assignUserIds.ts`.
 *
 *   yarn migrate:user-id                              # modo de prueba: solo informa, no escribe
 *   yarn migrate:user-id --apply                      # aplica los cambios
 *   yarn migrate:user-id --apply --drop-old-indexes   # además borra los índices antiguos
 *
 * En producción: aplicar ANTES de desplegar, desplegar y volver a aplicar con `--drop-old-indexes`.
 *
 * Usa la base de datos de `MONGODB_URI` (del entorno o del `.env`).
 */
import mongoose from 'mongoose';
import connectDB from '../src/config/db';
import {
  assignUserIds,
  dropOldIndexes,
  DuplicateUserNamesError,
  OwnerCount,
} from '../src/migrations/assignUserIds';

const OPTIONS = ['--apply', '--drop-old-indexes'];

const sum = (owners: OwnerCount[]) => owners.reduce((total, { count }) => total + count, 0);

const main = async () => {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => !OPTIONS.includes(arg));
  if (unknown.length > 0) {
    throw new Error(`Opción desconocida: ${unknown.join(', ')}. Opciones: ${OPTIONS.join(', ')}`);
  }
  const dryRun = !args.includes('--apply');

  await connectDB();
  const db = mongoose.connection.db!;
  console.log(
    `${dryRun ? 'MODO DE PRUEBA (sin --apply no se escribe nada)' : 'APLICANDO CAMBIOS'} · ` +
      `base de datos "${db.databaseName}"`,
  );

  const reports = await assignUserIds(db, { dryRun });
  for (const { collection, total, assigned, orphans } of reports) {
    console.log(
      `\n${collection}: ${sum(assigned)} de ${total} ` + (dryRun ? 'se asignarían' : 'asignados'),
    );
    for (const { name, count } of assigned) console.log(`  ${name}: ${count}`);
    for (const { name, count } of orphans) {
      console.log(`  SIN USUARIO "${name ?? '(sin nombre)'}": ${count} (no se tocan)`);
    }
  }
  const orphanCount = reports.reduce((total, { orphans }) => total + sum(orphans), 0);
  if (orphanCount > 0) {
    console.log(
      `\nATENCIÓN: ${orphanCount} documentos tienen un nombre que no es de ningún usuario. ` +
        'Nadie los verá en la aplicación.',
    );
  }

  if (!args.includes('--drop-old-indexes')) return;
  const indexes = await dropOldIndexes(db, { dryRun });
  console.log(`\nÍndices antiguos: ${indexes.length === 0 ? 'no queda ninguno' : ''}`);
  for (const { collection, index, status } of indexes) {
    const result =
      status === 'kept'
        ? 'NO se borra: falta el índice que lo sustituye (arranca antes la versión nueva)'
        : dryRun
          ? 'se borraría'
          : 'borrado';
    console.log(`  ${collection}.${index}: ${result}`);
  }
};

main()
  .catch((err) => {
    // En los errores previstos basta el mensaje
    console.error(err instanceof DuplicateUserNamesError ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
