// Dev-mode mail sender. In development (NODE_ENV!=='production' and no SMTP
// transport configured) it logs the full reset URL to stdout so a local
// developer can copy it into the browser. In production it only logs that a
// reset was sent — the live token must never land in the log collector.
//
// Replace sendResetEmail's implementation with a real nodemailer + SMTP
// transport when SMTP_* env vars are configured.

import { logger } from './log.js';

export type ResetMail = {
  to: string;
  username: string;
  resetUrl: string;
  expiresMinutes: number;
};

export async function sendResetEmail(msg: ResetMail): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';
  const smtpConfigured = Boolean(process.env.SMTP_HOST);

  if (smtpConfigured) {
    // Hook point for a future real sender. Log that we attempted a send, but
    // NEVER the URL or token itself — email delivery goes through SMTP, not
    // this process's log stream.
    logger.warn(
      { to: msg.to, hasSmtp: true },
      '[mailer] SMTP_HOST is set but the stub does not send real email yet. Configure a real transport.',
    );
    return;
  }

  if (isProduction) {
    // No SMTP + production = we cannot deliver the email. Log a loud warning
    // so operations notice, but still don't log the token.
    logger.error(
      { to: msg.to, username: msg.username },
      '[mailer] Password reset requested but no SMTP transport is configured in production. The user cannot receive the reset link.',
    );
    return;
  }

  // Development only: print the reset URL to the console for local testing.
  logger.info(
    {
      to: msg.to,
      username: msg.username,
      resetUrl: msg.resetUrl,
      expiresMinutes: msg.expiresMinutes,
    },
    '[mailer:dev-stub] password reset link — copy this URL to the user',
  );
}
