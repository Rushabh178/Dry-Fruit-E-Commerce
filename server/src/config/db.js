import mongoose from 'mongoose';
import env from './env.js';

export async function connectDB() {
  if (!env.mongoUri) {
    throw new Error('Missing MONGODB_URI in environment variables.');
  }

  await mongoose.connect(env.mongoUri, {
    autoIndex: env.nodeEnv !== 'production'
  });
}
