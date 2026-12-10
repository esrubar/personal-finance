import { isProvision } from './savingProjectKind';

describe('isProvision', () => {
  it.each([
    [{ kind: 'provision' as const }, true],
    [{ kind: 'saving' as const }, false],
    [{}, false],
  ])('%j -> %s', (project, expected) => {
    expect(isProvision(project)).toBe(expected);
  });
});
