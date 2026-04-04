import app from './app.js';
import { connectDB } from './config/db.js';
import env from './config/env.js';
import Payment from './modules/payments/payments.model.js';

async function bootstrap() {
  await connectDB();
  try {
    await Payment.syncIndexes();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Payment index sync warning:', error.message);
  }

  app.listen(env.port, () => {
    // eslint-disable-next-line no-console
    console.log(`API running on http://localhost:${env.port}`);
  });
}

bootstrap().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('Server bootstrap failed:', error.message);
  process.exit(1);
});
