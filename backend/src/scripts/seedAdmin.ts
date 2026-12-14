import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { env, validateRuntimeEnv } from '../config/env';
import { UserModel } from '../models/User';
import { AppSettingsModel } from '../models/AppSettings';

async function seedAdmin() {
  validateRuntimeEnv();
  await connectDatabase(env.mongodbUri);

  const username = env.seedAdminUsername.toLowerCase();
  const existing = await UserModel.findOne({ username });

  if (existing) {
    console.log(`[Seed] Admin user "${username}" already exists.`);
  } else {
    const passwordHash = await bcrypt.hash(env.seedAdminPassword, 12);
    await UserModel.create({
      username,
      passwordHash,
      role: 'admin',
      fullName: env.seedAdminName,
      isActive: true,
    });
    console.log(`[Seed] Created initial Admin account: username="${username}"`);
  }

  await AppSettingsModel.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true }
  );

  await disconnectDatabase();
}

seedAdmin().catch(async (err) => {
  console.error('[Seed Failed]', err);
  await disconnectDatabase();
  process.exit(1);
});
