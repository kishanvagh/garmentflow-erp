import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const cwdEnv = path.resolve(process.cwd(), '.env');
const backendDirEnv = path.resolve(__dirname, '../../.env');
dotenv.config({ path: fs.existsSync(cwdEnv) ? cwdEnv : backendDirEnv });

export const env = {
  port: Number(process.env.PORT || 5001),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'test' ? 'test-jwt-secret-key-garment' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  seedAdminUsername: process.env.SEED_ADMIN_USERNAME || 'admin',
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345',
  seedAdminName: process.env.SEED_ADMIN_NAME || 'Factory Administrator',
  cloudinaryUrl: process.env.CLOUDINARY_URL || '',
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  cloudinaryFolder: process.env.CLOUDINARY_FOLDER || 'garmentflow/machine-monitors',
};

export function validateRuntimeEnv(): void {
  if (!env.mongodbUri) {
    throw new Error(
      'MONGODB_URI is not set. Configure your MongoDB Atlas connection string in backend/.env'
    );
  }
  if (!env.jwtSecret || env.jwtSecret.length < 16) {
    throw new Error(
      'JWT_SECRET must be configured with at least 16 characters in backend/.env'
    );
  }
}
