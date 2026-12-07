import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, inject, vi } from 'vitest';
import { resetAuthRateLimits } from '../src/middlewares/rateLimit';

process.env.JWT_SECRET = 'test-secret';
process.env.NODE_ENV = 'test';

beforeAll(async () => {
  // Una base de datos por worker para que los ficheros en paralelo no se pisen
  const dbName = `test-${process.env.VITEST_POOL_ID ?? '0'}`;
  await mongoose.connect(inject('mongoUri'), { dbName });
  // Los services hacen console.error en los caminos de error; los silenciamos
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
  await resetAuthRateLimits();
});

afterAll(async () => {
  await mongoose.disconnect();
});
