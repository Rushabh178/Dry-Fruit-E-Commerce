/**
 * Seed script — creates the superadmin only if no user with that email exists.
 *
 * Idempotent: if a user with SUPERADMIN_EMAIL already exists the script will:
 *   - do nothing if role is already 'superadmin'
 *   - elevate role to 'superadmin' (without touching the password) if role differs
 *
 * Usage:  cd server && npm run seed:admin
 *
 * Required env vars in server/.env
 *   SUPERADMIN_EMAIL    -- permanent verified email for the superadmin account
 *   SUPERADMIN_PASSWORD -- initial password (>= 12 chars); used ONLY on first creation
 *   MONGODB_URI         -- MongoDB connection string
 */

import 'dotenv/config';
import dns from 'node:dns';
import mongoose from 'mongoose';
import User from '../modules/users/users.model.js';

// Node's resolver can fail SRV lookups (mongodb+srv) with some system DNS setups.
dns.setServers(['8.8.8.8', '1.1.1.1']);

// ── Pre-flight validation ─────────────────────────────────────────────────────

function abort(message) {
  console.error(`\nSeed error: ${message}\n`);
  process.exit(1);
}

const EMAIL    = (process.env.SUPERADMIN_EMAIL    || '').trim().toLowerCase();
const PASSWORD = (process.env.SUPERADMIN_PASSWORD || '').trim();
const NAME     = (process.env.SUPERADMIN_NAME     || 'Super Admin').trim();
const URI      = process.env.MONGODB_URI || '';

if (!EMAIL)               abort('SUPERADMIN_EMAIL is not set in server/.env.');
if (!PASSWORD)            abort('SUPERADMIN_PASSWORD is not set in server/.env.');
if (PASSWORD.length < 12) abort('SUPERADMIN_PASSWORD must be at least 12 characters.');
if (!URI)                 abort('MONGODB_URI is not set in server/.env.');

// ── Main ─────────────────────────────────────────────────────────────────────

async function run() {
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 15000 });
  console.log('Connected to MongoDB.');

  const existing = await User.findOne({ email: EMAIL });

  if (existing) {
    if (existing.role === 'superadmin') {
      console.log(`Superadmin already exists (${EMAIL}). Nothing to do.`);
    } else {
      // Account exists with a different role -- elevate without touching the password.
      existing.role = 'superadmin';
      existing.isActive = true;
      await existing.save();
      console.log(`Existing account elevated to superadmin: ${EMAIL}`);
    }
  } else {
    // Fresh creation -- the User model's pre-save hook hashes the password.
    await User.create({
      name: NAME,
      email: EMAIL,
      password: PASSWORD,
      role: 'superadmin',
      isActive: true
    });
    console.log(`Superadmin created: ${EMAIL}`);
  }

  console.log('\nSeed complete:');
  console.log(`  Email : ${EMAIL}`);
  console.log(`  Role  : superadmin`);
  console.log('');
}

run()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  })
  .finally(() => mongoose.disconnect());
