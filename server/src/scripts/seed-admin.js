/**
 * Seed script: creates / updates the superadmin user.
 *
 * Usage:
 *   npm run seed:admin --prefix server
 *   — or —
 *   cd server && npm run seed:admin
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

dotenv.config();

const ADMIN_EMAIL = 'shrishrimalrushabh@gmail.com';
const ADMIN_PASSWORD = 'admin';
const ADMIN_NAME = 'Rushabh Shrishrimal';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin', 'superadmin'], default: 'user' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

async function run() {
  const uri = process.env.MONGODB_URI || '';

  if (!uri) {
    console.error('Error: MONGODB_URI is not set in server/.env');
    process.exit(1);
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log('Connected to MongoDB.');

  // Use raw model to bypass pre-save hook (we hash manually here)
  const User = mongoose.models.User || mongoose.model('User', userSchema);

  const hashed = await bcrypt.hash(ADMIN_PASSWORD, 10);

  const existing = await User.findOne({ email: ADMIN_EMAIL });

  if (existing) {
    existing.name = ADMIN_NAME;
    existing.password = hashed;
    existing.role = 'superadmin';
    existing.isActive = true;
    await existing.save();
    console.log(`Superadmin updated: ${ADMIN_EMAIL}`);
  } else {
    await User.create({
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      password: hashed,
      role: 'superadmin',
      isActive: true
    });
    console.log(`Superadmin created: ${ADMIN_EMAIL}`);
  }

  console.log('');
  console.log('Admin credentials:');
  console.log(`  Email   : ${ADMIN_EMAIL}`);
  console.log(`  Password: ${ADMIN_PASSWORD}`);
  console.log(`  Role    : superadmin`);
  console.log('');
  console.log('Login URL: http://localhost:5173/secure-admin-login');

  await mongoose.disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
