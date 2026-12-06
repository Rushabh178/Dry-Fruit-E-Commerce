import cookieParser from 'cookie-parser';
import { UPLOADS_DIR } from './utils/deliveryProofStorage.js';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';
import { globalErrorHandler, notFoundHandler } from './middlewares/error.middleware.js';
import apiRouter from './routes/index.js';

const app = express();

// Behind Caddy/nginx: trust one proxy hop so req.protocol, rate limiting and client IPs are correct.
app.set('trust proxy', 1);

app.use(
  helmet({
    // Required for OAuth popup flows (Google/Firebase) to avoid COOP popup polling errors.
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }

      const allowedOrigins = new Set(env.clientUrls || [env.clientUrl]);
      if (env.nodeEnv !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/i.test(origin)) {
        callback(null, origin);
        return;
      }

      if (allowedOrigins.has(origin)) {
        callback(null, origin);
        return;
      }

      callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 400,
    standardHeaders: true,
    legacyHeaders: false
  })
);

// Locally stored uploads (delivery proof photos when Cloudinary is not configured).
app.use(
  '/uploads',
  (_req, res, next) => {
    // The client runs on a different origin; helmet's default would block <img> loads.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  },
  express.static(UPLOADS_DIR, { fallthrough: false, index: false, dotfiles: 'deny' })
);

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api', apiRouter);
app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
