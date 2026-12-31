import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { assertStrongPassword } from '../utils/passwordPolicy.js';

const clean = (o) => String(o || '').trim().replace(/\/+$/, '');

// Only your own website (plus any listed in EXTRA_ORIGINS) may call the API from a browser
export const allowedOrigins = () => new Set(
  [env.CLIENT_URL, ...String(process.env.EXTRA_ORIGINS || '').split(','), ...(env.NODE_ENV === 'production' ? [] : ['http://localhost:5173', 'http://127.0.0.1:5173'])]
    .map(clean)
    .filter(Boolean)
);
export const isAllowedOrigin = (origin) => !origin || allowedOrigins().has(clean(origin));

// Search boxes must be treated as plain text, never as a pattern
export const escapeSearch = (req, _res, next) => {
  for (const key of ['search', 'city', 'action', 'entityType', 'actorEmail']) {
    if (req.query[key] !== undefined) req.query[key] = String(req.query[key]).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  next();
};

// New passwords typed for any account must not be easy to guess
export const strongPasswords = (req, _res, next) => {
  const path = req.path;
  if (/\/auth\/login$/.test(path) || req.method === 'GET') return next();
  try {
    const p = req.body?.newPassword || (/staff|set-password|users/.test(path) ? req.body?.password : '');
    if (p) assertStrongPassword(p);
    return next();
  } catch (e) {
    return next(e);
  }
};

// Stops password guessing on one account from many internet addresses
export const accountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  skip: (req) => env.NODE_ENV === 'test' || !/\/auth\/login$/.test(req.path),
  keyGenerator: (req) => `account:${String(req.body?.email || '').trim().toLowerCase()}`,
  message: { success: false, message: 'Too many wrong passwords. Try again after 15 minutes.' },
});

export const warnWeakSecrets = () => {
  if (env.NODE_ENV !== 'production') return;
  if (env.JWT_SECRET.length < 32) console.warn('SECURITY: JWT_SECRET is short. Run: npm run new-secrets');
  if (env.SUPER_JWT_SECRET === env.JWT_SECRET) console.warn('SECURITY: set a different SUPER_JWT_SECRET.');
};
