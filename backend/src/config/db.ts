import mongoose from 'mongoose';
import { env } from './env';

let lastConnectionError: string | null = null;
let isConnecting = false;

export async function connectDatabase(uri = env.mongodbUri): Promise<void> {
  if (!uri) {
    throw new Error('MongoDB Atlas URI is required.');
  }
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (isConnecting) {
    return;
  }

  isConnecting = true;
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 20,
    });
    lastConnectionError = null;
  } catch (err) {
    lastConnectionError = err instanceof Error ? err.message : 'Unknown MongoDB connection error';
    throw err;
  } finally {
    isConnecting = false;
  }
}

export function getDatabaseHealth(): {
  connected: boolean;
  readyState: number;
  stateLabel: string;
  lastError: string | null;
} {
  const stateMap: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    readyState,
    stateLabel: stateMap[readyState] || 'unknown',
    lastError: lastConnectionError,
  };
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
