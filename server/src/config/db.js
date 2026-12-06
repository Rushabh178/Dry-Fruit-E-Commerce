import mongoose from 'mongoose';
import env from './env.js';

export async function connectDB() {
  if (!env.mongoUri) {
    throw new Error('Missing MONGODB_URI in environment variables.');
  }

  await mongoose.connect(env.mongoUri, {
    // Production normally skips index builds; AUTO_INDEX=true lets a fresh database create them on first start.
    autoIndex: process.env.AUTO_INDEX ? process.env.AUTO_INDEX === 'true' : env.nodeEnv !== 'production'
  });
}
