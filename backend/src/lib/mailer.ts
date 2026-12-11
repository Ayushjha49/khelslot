import nodemailer, { type Transporter } from 'nodemailer';

import { env } from '../config/env.js';
import { logger } from './logger.js';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

type TransportKind = 'smtp' | 'ethereal' | 'json';

interface Mailer {
  kind: TransportKind;
  transporter: Transporter;
}

/**
 * Which way emails leave the app, decided once:
 *   - SMTP_* set               → that SMTP server (Mailtrap, Resend, a real provider).
 *   - development, no SMTP_*   → a throwaway Ethereal inbox, created on the first email. Nothing is
 *                                delivered; each email gets a preview link in the API log.
 *   - tests or production without SMTP_* → JSON transport: the email is built and dropped. A
 *                                production server must never quietly mail through Ethereal.
 */
function pickTransportKind(): TransportKind {
  if (env.SMTP_HOST) return 'smtp';
  return env.NODE_ENV === 'development' ? 'ethereal' : 'json';
}

let mailerPromise: Promise<Mailer> | undefined;

async function createMailer(): Promise<Mailer> {
  const kind = pickTransportKind();
  if (kind === 'smtp') {
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      // Port 465 speaks TLS from the first byte; 587/2525 upgrade with STARTTLS.
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
    return { kind, transporter };
  }
  if (kind === 'ethereal') {
    // One API call to ethereal.email for a fresh test account (no sign-up needed).
    const account = await nodemailer.createTestAccount();
    logger.info({ inbox: account.user }, 'mailer: using an Ethereal test inbox');
    const transporter = nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    });
    return { kind, transporter };
  }
  if (env.NODE_ENV === 'production') {
    logger.warn('mailer: SMTP_* not set, emails are built but not sent');
  }
  return { kind, transporter: nodemailer.createTransport({ jsonTransport: true }) };
}

function getMailer(): Promise<Mailer> {
  mailerPromise ??= createMailer().catch((error: unknown) => {
    // Ethereal unreachable (offline?): forget the failure so the next email tries again.
    mailerPromise = undefined;
    throw error;
  });
  return mailerPromise;
}

/**
 * Sends one email. Rejects if the server refuses it; callers that must not wait for or fail on
 * email use `fireAndForget` in the notifications module.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const { kind, transporter } = await getMailer();
  const info: unknown = await transporter.sendMail({ from: env.MAIL_FROM, ...message });
  if (kind === 'ethereal') {
    const previewUrl = nodemailer.getTestMessageUrl(
      info as Parameters<typeof nodemailer.getTestMessageUrl>[0],
    );
    logger.info(
      { subject: message.subject, to: message.to, previewUrl: previewUrl || null },
      'mailer: email sent to Ethereal',
    );
  }
}
