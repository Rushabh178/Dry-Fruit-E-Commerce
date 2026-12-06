import dns from 'node:dns';
import app from './app.js';

// Node's resolver can fail SRV lookups (mongodb+srv) with some system DNS setups.
if (process.env.NODE_ENV !== 'production') {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}
import { connectDB } from './config/db.js';
import env from './config/env.js';
import accessService from './modules/access/access.service.js';
import ordersService from './modules/orders/orders.service.js';
import Payment from './modules/payments/payments.model.js';

async function bootstrap() {
  await connectDB();
  try {
    await Payment.syncIndexes();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Payment index sync warning:', error.message);
  }

  await accessService.ensureSystemGroups().catch((e) => console.warn('Access groups init:', e.message));

  // Unclaimed "send to all delivery staff" offers escalate to admin/inventory after 10 minutes.
  setInterval(() => {
    ordersService.sweepDispatches().catch((e) => console.warn('Dispatch sweep:', e.message));
  }, 30 * 1000).unref();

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
