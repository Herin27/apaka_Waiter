import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { withoutTenantScope } from '../context/tenantContext.js';
import { sendPlatformEmail } from './mail.service.js';

export const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
export const unusableHash = () => bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);

// One-time link, valid for 24 hours. The token sits after # so it never reaches server logs.
export const sendSetupLink = async (user) => {
  const token = crypto.randomBytes(32).toString('hex');
  await withoutTenantScope(() =>
    User.updateOne({ _id: user._id }, { passwordSetupHash: hashToken(token), passwordSetupExpires: new Date(Date.now() + 86400000) })
  );
  const link = `${env.CLIENT_URL.replace(/\/$/, '')}/set-password#${token}`;
  let emailed = false;
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const sent = await sendPlatformEmail({
      to: user.email,
      subject: 'Set your Aapka Waiter password',
      text: `Hello ${user.name}, set your password here (valid 24 hours):\n${link}`,
    });
    emailed = sent?.mode === 'smtp';
  }
  return { link, emailed, email: user.email };
};
