/**
 * Convierte las fechas de gastos, ingresos y aportaciones en días de calendario (00:00 UTC). Ver
 * `src/migrations/normalizeCalendarDays.ts`.
 *
 *   yarn migrate:calendar-days            # modo de prueba: cuenta lo que cambiaría, no escribe
 *   yarn migrate:calendar-days --apply    # aplica los cambios
 *
 * Usa la base de datos de `MONGODB_URI` (del entorno o del `.env`).
 */
import mongoose from 'mongoose';
import connectDB from '../src/config/db';
import { appTimeZone } from '../src/config/timezone';
import { normalizeCalendarDays } from '../src/migrations/normalizeCalendarDays';

const main = async () => {
  const dryRun = !process.argv.includes('--apply');
  await connectDB();
  console.log(
    `${dryRun ? 'MODO DE PRUEBA (sin --apply no se escribe nada)' : 'APLICANDO CAMBIOS'} · ` +
      `base de datos "${mongoose.connection.name}" · zona ${appTimeZone()}`,
  );

  const reports = await normalizeCalendarDays({ dryRun });
  for (const report of reports) {
    console.log(
      `\n${report.collection}.${report.field}: ${report.changed} de ${report.checked} ` +
        (dryRun ? 'cambiarían' : 'cambiados'),
    );
    for (const sample of report.samples) {
      console.log(`  ${sample._id}  ${sample.from}  ->  ${sample.to}`);
    }
  }
};

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
