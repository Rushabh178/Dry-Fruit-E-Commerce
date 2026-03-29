import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

function maskUri(uri) {
  return uri.replace(/(mongodb(?:\+srv)?:\/\/[^:]+:)([^@]+)(@.*)/, '$1******$3');
}

async function run() {
  const uri = process.env.MONGODB_URI || '';

  if (!uri) {
    console.error('MONGODB_URI is missing in server/.env');
    process.exit(1);
  }

  console.log('Testing MongoDB connection with URI:', maskUri(uri));

  if (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://')) {
    console.error('MONGODB_URI must start with mongodb:// or mongodb+srv://');
    process.exit(1);
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 12000,
      connectTimeoutMS: 12000
    });

    console.log('MongoDB connection successful.');
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    const message = error?.message || 'Unknown connection error';
    const code = error?.code || error?.name || 'unknown';

    console.error('MongoDB connection failed.');
    console.error('Reason:', message);
    console.error('Code:', code);

    if (/authentication failed|bad auth/i.test(message)) {
      console.error('Hint: Check Atlas DB username/password and URL-encode special chars in password.');
    } else if (/ENOTFOUND|ECONNREFUSED|querySrv/i.test(message)) {
      console.error('Hint: Check DNS/network and Atlas hostname, or try a non-SRV mongodb:// URI.');
    } else if (/IP|whitelist|not authorized/i.test(message)) {
      console.error('Hint: Add your IP in Atlas Network Access.');
    }

    process.exit(1);
  }
}

run();
