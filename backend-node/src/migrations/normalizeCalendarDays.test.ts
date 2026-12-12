import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { createAuditable } from '../auditable/auditableService';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeModel } from '../income/incomeModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { createCategory, createExpenseDoc, createIncomeDoc, day, USER } from '../../test/helpers';
import { SERVER_TIME_ZONES, useServerTimeZone } from '../../test/timezone';
import { normalizeCalendarDays } from './normalizeCalendarDays';

const utc = (iso: string) => new Date(iso);

describe.each(SERVER_TIME_ZONES)('normalizeCalendarDays con el servidor en %s', (zone) => {
  useServerTimeZone(zone);

  /** Datos como los guardaba la versión anterior: instantes con hora. */
  const seedOldData = async () => {
    const category = (await createCategory())._id;
    // Medianoche del 1 de mayo en Madrid (verano): 30 de abril a las 22:00 UTC
    const expense = await createExpenseDoc({
      amount: 10,
      category,
      transactionDate: utc('2026-04-30T22:00:00.000Z'),
    });
    // Alta desde el formulario con la hora actual: 15 de enero a las 20:15 en Madrid (invierno)
    const income = await createIncomeDoc({
      amount: 20,
      category,
      transactionDate: utc('2026-01-15T19:15:00.000Z'),
    });
    // Ya es un día de calendario
    const alreadyDay = await createExpenseDoc({
      amount: 30,
      category,
      transactionDate: day('2026-03-10'),
    });
    // Sin fecha: no se toca
    const noDate = await ExpenseModel.create({
      amount: 40,
      realAmount: 40,
      category,
      auditable: createAuditable(USER),
    });
    // Aportación del plan mensual creada en local (día 3 en Madrid)
    const entry = await SavingEntryModel.create({
      projectId: new Types.ObjectId(),
      amount: 50,
      date: utc('2026-06-02T22:00:00.000Z'),
      auditable: createAuditable(USER),
    });
    return { expense, income, alreadyDay, noDate, entry };
  };

  it('pasa cada fecha al día en el que cae en Madrid', async () => {
    const docs = await seedOldData();

    const reports = await normalizeCalendarDays({ dryRun: false });

    expect(reports.map((r) => [r.collection, r.checked, r.changed])).toEqual([
      ['expenses', 2, 1],
      ['incomes', 1, 1],
      ['savingentries', 1, 1],
    ]);
    expect((await ExpenseModel.findById(docs.expense._id))?.transactionDate).toEqual(
      day('2026-05-01'),
    );
    expect((await IncomeModel.findById(docs.income._id))?.transactionDate).toEqual(
      day('2026-01-15'),
    );
    expect((await ExpenseModel.findById(docs.alreadyDay._id))?.transactionDate).toEqual(
      day('2026-03-10'),
    );
    expect((await ExpenseModel.findById(docs.noDate._id))?.transactionDate).toBeUndefined();
    expect((await SavingEntryModel.findById(docs.entry._id))?.date).toEqual(day('2026-06-03'));
  });

  it('es idempotente', async () => {
    await seedOldData();
    await normalizeCalendarDays({ dryRun: false });

    const second = await normalizeCalendarDays({ dryRun: false });

    expect(second.map((r) => r.changed)).toEqual([0, 0, 0]);
  });

  it('en modo de prueba no escribe nada y enseña ejemplos', async () => {
    const { expense } = await seedOldData();

    const reports = await normalizeCalendarDays({ dryRun: true });

    expect(reports[0].samples).toEqual([
      {
        _id: expense._id.toString(),
        from: '2026-04-30T22:00:00.000Z',
        to: '2026-05-01T00:00:00.000Z',
      },
    ]);
    expect((await ExpenseModel.findById(expense._id))?.transactionDate).toEqual(
      utc('2026-04-30T22:00:00.000Z'),
    );
  });
});
