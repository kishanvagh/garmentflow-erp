import { createApp } from './app';
import { connectDatabase } from './config/db';
import { env, validateRuntimeEnv } from './config/env';

async function bootstrap() {
  validateRuntimeEnv();
  await connectDatabase(env.mongodbUri);
  console.log('[DB] Connected to MongoDB Atlas successfully');

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[API] Garment Management Server running on port ${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Startup Failed]', err instanceof Error ? err.message : err);
  process.exit(1);
});
