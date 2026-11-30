import { describe, expect, it } from 'vitest';
import { getSavingProjectWithEntries } from './savingProjectService';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { createAuditable } from '../auditable/auditableService';
import { USER, createCategory, createExpenseDoc, createSavingProject } from '../../test/helpers';

describe('getSavingProjectWithEntries', () => {
  it('incluye la categoría y el _id en las líneas de gasto, pero no en las aportaciones', async () => {
    const category = await createCategory('Viajes');
    const project = await createSavingProject(1000);

    const contribution = await SavingEntryModel.create({
      projectId: project._id,
      amount: 300,
      date: new Date('2026-01-01'),
      note: 'Aportación',
      auditable: createAuditable(USER),
    });
    const expense = await createExpenseDoc({
      amount: 120,
      category: category._id,
      projectId: project._id,
      transactionDate: new Date('2026-02-01'),
      description: 'Hotel',
    });

    const result = await getSavingProjectWithEntries(project._id.toString(), USER);

    expect(result.savingEntries).toHaveLength(2);
    const [expenseLine, contributionLine] = result.savingEntries;

    expect(expenseLine).toMatchObject({ amount: -120, note: 'Hotel' });
    expect(expenseLine._id?.toString()).toBe(expense._id.toString());
    expect(expenseLine.category?.name).toBe('Viajes');
    expect(expenseLine.category?._id.toString()).toBe(category._id.toString());

    expect(contributionLine._id?.toString()).toBe(contribution._id.toString());
    expect(contributionLine.category).toBeUndefined();
  });
});
