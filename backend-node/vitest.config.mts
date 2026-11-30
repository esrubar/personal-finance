import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    // Arranca un MongoDB en memoria (replica set, necesario para transacciones) una sola vez
    globalSetup: ['test/globalSetup.ts'],
    // Conecta mongoose y limpia las colecciones entre tests
    setupFiles: ['test/setup.ts'],
    pool: 'forks',
    // El primer arranque descarga el binario de MongoDB
    hookTimeout: 120_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts', 'src/types/**'],
    },
  },
});
