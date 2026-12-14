import http from 'http';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import cron from 'node-cron';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { initSocket } from './sockets/index.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { sanitizeXss } from './middleware/sanitizeXss.js';
import { enforceTenantStatus } from './middleware/enforceTenantStatus.js';
import { attachImpersonationContext } from './middleware/impersonationGuard.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { startAutoConfirmScheduler } from './services/autoConfirm.scheduler.js';
import { startLateOrderScheduler } from './services/lateOrder.scheduler.js';
import { startDailySummaryScheduler } from './services/dailySummary.scheduler.js';
import { runBillingLifecycleJob } from './services/billingJob.service.js';
import { runWithTenant } from './context/tenantContext.js';
import v1Routes from './routes/index.js';

const app = express();
app.set('trust proxy', 1);
const httpServer = http.createServer(app);

initSocket(httpServer);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", env.CLIENT_URL, 'ws:', 'wss:', 'https://api.razorpay.com'],
        frameSrc: ["'self'", 'https://api.razorpay.com'],
      },
    },
  })
);

const normalizeOrigin = (u) => String(u || '').trim().replace(/\/+$/, '');

app.use(
  cors({
    origin: (origin, callback) => {
      const cleanOrigin = normalizeOrigin(origin);
      const allowedExact = new Set([
        normalizeOrigin(env.CLIENT_URL),
        'http://localhost:5173',
        'http://127.0.0.1:5173',
      ].filter(Boolean));

      if (
        !cleanOrigin ||
        allowedExact.has(cleanOrigin) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(cleanOrigin)
      ) {
        callback(null, true);
      } else {
        callback(new Error(`Not allowed by CORS policy: ${origin}`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  })
);

app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'));

app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(mongoSanitize({ replaceWith: '_' }));
app.use(sanitizeXss);
app.use(cookieParser());

app.use((req, _res, next) => {
  runWithTenant(null, () => next());
});

app.use('/uploads', express.static(path.resolve('uploads')));

app.use('/api', apiLimiter);
app.use('/api/v1', attachImpersonationContext, enforceTenantStatus, v1Routes);

app.use(notFound);
app.use(errorHandler);

process.on('uncaughtException', (err) => {
  if (err && /handleUpgrade|ERR_SOCKET_ALREADY_BOUND|ECONNRESET/i.test(String(err.message || ''))) {
    console.warn('⚠️ Suppressed transient socket/upgrade error:', err.message);
    return;
  }
  console.error('❌ Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('⚠️ Unhandled Promise Rejection:', reason);
});

const startServer = async () => {
  await connectDB();
  startAutoConfirmScheduler();
  startLateOrderScheduler();
  startDailySummaryScheduler();
  cron.schedule('0 2 * * *', async () => {
    try {
      await runBillingLifecycleJob();
    } catch (e) {
      console.error('⚠️ Billing cron error:', e.message);
    }
  });
  httpServer.listen(env.PORT, () => {
    console.log(`🚀 Aapka Waiter Server running on http://localhost:${env.PORT} [${env.NODE_ENV}]`);
  });
};

if (env.NODE_ENV !== 'test') {
  startServer();
}

export { app, httpServer };
