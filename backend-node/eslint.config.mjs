// typescript-eslint aún no soporta TypeScript 7: `typescript` es un alias de
// `@typescript/typescript6` (la API de TS 6, que es la que usa este lint) y `tsc` viene de
// `@typescript/native` (TS 7). Cuando typescript-eslint soporte TS 7, quitar los dos alias del
// package.json y volver a `"typescript": "^7.x"`.
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['coverage', 'dist'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended, prettier],
    files: ['**/*.{ts,mts}'],
    rules: {
      // TODO(#26): pasar a 'error' cuando se cierre la #26, que está quitando los `any` del backend.
      '@typescript-eslint/no-explicit-any': 'warn',
      // `const { _id, auditable, ...rest } = obj` es la forma de quitar campos de un objeto
      '@typescript-eslint/no-unused-vars': [
        'error',
        { ignoreRestSiblings: true, argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
