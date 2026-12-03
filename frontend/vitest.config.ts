import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Config de tests separada de vite.config.ts: vitest trae su propia versión de vite y sus
// tipos no encajan con los del vite del proyecto, así que este fichero no entra en `tsc -b`.
export default defineConfig({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  plugins: [react() as any],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: false,
    // Buscar por rol en páginas completas de antd es lento en jsdom: en CI hay tests de más de 5 s
    testTimeout: 15_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx'],
    },
  },
});
