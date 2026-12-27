import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  SUPER_JWT_SECRET: z.string().optional().default(''),
  SUPER_JWT_EXPIRES_IN: z.string().default('2h'),
  SUPERADMIN_EMAIL: z.string().optional().default(''),
  SUPERADMIN_PASSWORD: z.string().optional().default(''),
  REQUIRE_SUPERADMIN_2FA: z.string().optional().default(process.env.NODE_ENV === 'test' ? 'false' : 'true'),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),
  ENABLE_WEB_PUSH: z.string().optional().default('false'),
  VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().optional().default('mailto:admin@aapkawaiter.demo'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-2.5-flash'),
  OWNER_ALERT_EMAIL: z.string().optional().default('patelherin15@gmail.com'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().optional().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  SUPER_JWT_SECRET: parsed.data.SUPER_JWT_SECRET || parsed.data.JWT_SECRET,
  REQUIRE_SUPERADMIN_2FA: parsed.data.REQUIRE_SUPERADMIN_2FA === 'true',
  ENABLE_WEB_PUSH: parsed.data.ENABLE_WEB_PUSH === 'true',
};
