import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Config de tests separada de vite.config.ts; este fichero no entra en `tsc -b`.
export default defineConfig({
  plugins: [react()],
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
