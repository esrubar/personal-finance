import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { createSavingEntrySchema, updateSavingEntrySchema } from './savingEntrySchema';

const projectId = new Types.ObjectId().toString();

// La edición de aportaciones aún no tiene ruta: se comprueba aquí la lista blanca de su esquema
describe('updateSavingEntrySchema', () => {
  it('solo deja los campos permitidos', () => {
    const data = updateSavingEntrySchema.parse({
      note: 'Nueva',
      _id: new Types.ObjectId().toString(),
      extra: 'x',
      auditable: { createdBy: 'eve', updatedBy: 'eve' },
      'auditable.createdBy': 'eve',
    });

    expect(data).toEqual({ note: 'Nueva' });
  });

  it('convierte la fecha a Date', () => {
    const data = updateSavingEntrySchema.parse({ date: '2026-03-01T10:00:00.000Z' });

    expect(data.date).toEqual(new Date('2026-03-01T10:00:00.000Z'));
  });

  it.each([
    [{ projectId: { $ne: null } }, 'El proyecto de ahorro no es válido'],
    [{ projectId: 'no-es-un-id' }, 'El proyecto de ahorro no es válido'],
    [{ amount: '20' }, 'El importe debe ser un número'],
    [{ date: 'ayer' }, 'La fecha no es válida'],
  ])('rechaza %j', (body, message) => {
    const result = updateSavingEntrySchema.safeParse(body);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toEqual([message]);
  });
});

describe('createSavingEntrySchema', () => {
  it('exige proyecto e importe', () => {
    expect(createSavingEntrySchema.safeParse({ projectId, amount: 10 }).success).toBe(true);
    expect(createSavingEntrySchema.safeParse({ amount: 10 }).success).toBe(false);
    expect(createSavingEntrySchema.safeParse({ projectId }).success).toBe(false);
  });
});
