import { describe, expect, it } from 'vitest';
import { SavingEntryModel } from './savingEntryModel';

describe('SavingEntryModel', () => {
  // Sin estos índices, los totales del mes y el plan mensual recorren la colección entera
  it('tiene índices por usuario y fecha y por usuario y nota', async () => {
    await SavingEntryModel.init();

    const keys = (await SavingEntryModel.collection.indexes()).map((index) => index.key);

    expect(keys).toEqual(
      expect.arrayContaining([
        { userId: 1, date: -1 },
        { userId: 1, note: 1 },
      ]),
    );
  });
});
