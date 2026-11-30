import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { excludeProjectExpenses } from './queryHelper';
import { isObjectId } from './objectIdValidator';

describe('excludeProjectExpenses', () => {
  it('filtra los gastos sin proyecto de ahorro', () => {
    expect(excludeProjectExpenses()).toEqual({
      $or: [{ projectId: { $exists: false } }, { projectId: null }],
    });
  });
});

describe('isObjectId', () => {
  it('acepta un ObjectId válido', () => {
    expect(isObjectId(new Types.ObjectId().toString())).toBe(true);
  });

  it.each(['abc', '', 'c3d1f0e2-7b1a-4c6e-9f00-123456789abc'])('rechaza "%s"', (value) => {
    expect(isObjectId(value)).toBe(false);
  });
});
