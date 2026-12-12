import { mongo } from 'mongoose';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeModel } from '../income/incomeModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { toCalendarDay } from '../utils/dateUtils';

/*
 * Migración de las fechas de los movimientos a días de calendario (issue #74).
 *
 * Antes se guardaba un instante con hora: el frontend enviaba la medianoche (o la hora actual) del
 * navegador, en Madrid, que en UTC es el día anterior a las 22:00/23:00. Ahora se guarda el día a
 * las 00:00 UTC. Cada fecha se convierte al día en el que cae en la zona horaria de la app
 * (Europe/Madrid), que es el que veía el usuario. Es idempotente: una fecha que ya es un día de
 * calendario se queda igual.
 */

interface Target {
  name: string;
  collection: () => mongo.Collection<mongo.Document>;
  field: string;
}

const TARGETS: Target[] = [
  { name: 'expenses', collection: () => ExpenseModel.collection, field: 'transactionDate' },
  { name: 'incomes', collection: () => IncomeModel.collection, field: 'transactionDate' },
  { name: 'savingentries', collection: () => SavingEntryModel.collection, field: 'date' },
];

export interface ChangeSample {
  _id: string;
  from: string;
  to: string;
}

export interface CollectionReport {
  collection: string;
  field: string;
  /** Documentos con fecha revisados. */
  checked: number;
  /** Documentos cuya fecha cambia (o cambiaría en modo de prueba). */
  changed: number;
  /** Algunos cambios de ejemplo. */
  samples: ChangeSample[];
}

const SAMPLE_SIZE = 5;
const BATCH_SIZE = 500;

const normalizeCollection = async (
  { name, collection, field }: Target,
  dryRun: boolean,
): Promise<CollectionReport> => {
  const report: CollectionReport = { collection: name, field, checked: 0, changed: 0, samples: [] };
  let batch: mongo.AnyBulkWriteOperation<mongo.Document>[] = [];

  const flush = async () => {
    if (!dryRun && batch.length > 0) await collection().bulkWrite(batch, { ordered: false });
    batch = [];
  };

  const cursor = collection().find({ [field]: { $type: 'date' } }, { projection: { [field]: 1 } });
  for await (const doc of cursor) {
    report.checked++;
    const current = doc[field] as Date;
    const normalized = toCalendarDay(current);
    if (normalized.getTime() === current.getTime()) continue;

    report.changed++;
    if (report.samples.length < SAMPLE_SIZE) {
      report.samples.push({
        _id: String(doc._id),
        from: current.toISOString(),
        to: normalized.toISOString(),
      });
    }
    batch.push({
      updateOne: { filter: { _id: doc._id }, update: { $set: { [field]: normalized } } },
    });
    if (batch.length >= BATCH_SIZE) await flush();
  }
  await flush();

  return report;
};

/**
 * Normaliza las fechas de gastos, ingresos y aportaciones a días de calendario (00:00 UTC). Con
 * `dryRun` solo cuenta lo que cambiaría, sin escribir nada.
 */
export const normalizeCalendarDays = async ({ dryRun }: { dryRun: boolean }) => {
  const reports: CollectionReport[] = [];
  for (const target of TARGETS) reports.push(await normalizeCollection(target, dryRun));
  return reports;
};
