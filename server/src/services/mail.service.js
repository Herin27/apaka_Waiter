import { env } from '../config/env.js';

export const sendPlatformEmail = async ({ to, subject, text, html = '' }) => {
  if (!to) return { sent: false, reason: 'Missing recipient email' };

  const smtpHost = process.env.SMTP_HOST || env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER || env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS || env.SMTP_PASS;
  const smtpPort = Number(process.env.SMTP_PORT || env.SMTP_PORT || 587);

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const nodemailerMod = await import('nodemailer').catch(() => null);
      if (nodemailerMod?.default) {
        const transporter = nodemailerMod.default.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: { user: smtpUser, pass: smtpPass },
        });
        await transporter.sendMail({
          from: `"HeryxStudio Control Center" <${smtpUser}>`,
          to,
          subject,
          text,
          ...(html ? { html } : {}),
        });
        console.log('✉️ [SMTP SENT]', { to, subject });
        return { sent: true, mode: 'smtp' };
      }
    } catch (err) {
      console.error('⚠️ [SMTP ERROR]', err.message);
    }
  }

  console.log('✉️ [MAIL NOTIFICATION]', {
    to,
    subject,
    preview: String(text || '').slice(0, 260),
  });
  return { sent: true, mode: 'logged' };
};
