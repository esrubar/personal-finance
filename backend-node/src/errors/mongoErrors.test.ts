import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { isDuplicateKeyError } from './mongoErrors';

// Modelo solo para el test, con un índice único
const UniqueThing =
  mongoose.models.UniqueThing ??
  mongoose.model('UniqueThing', new mongoose.Schema({ key: { type: String, unique: true } }));

describe('isDuplicateKeyError', () => {
  it('detecta el error real de MongoDB al violar un índice único', async () => {
    await UniqueThing.init();
    await UniqueThing.create({ key: 'a' });

    const err = await UniqueThing.create({ key: 'a' }).catch((e: unknown) => e);

    expect(isDuplicateKeyError(err)).toBe(true);
  });

  it.each([
    ['un error genérico', new Error('otro')],
    ['otro código de MongoDB', Object.assign(new Error('x'), { code: 121 })],
    ['el código como texto', { code: '11000' }],
    ['null', null],
    ['undefined', undefined],
  ])('no confunde %s con un duplicado', (_, err) => {
    expect(isDuplicateKeyError(err)).toBe(false);
  });
});
