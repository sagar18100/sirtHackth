/**
 * Zero-dependency password-reset email sender.
 * Supports Resend HTTPS API (RESEND_API_KEY + EMAIL_FROM) out of the box.
 * If email keys are not configured yet, reports emailConfigured: false cleanly (never fakes delivery).
 */
export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendPasswordResetEmail({ to, resetToken, appUrl }) {
  if (!isEmailConfigured()) {
    return {
      sent: false,
      emailConfigured: false,
      reason:
        'Password reset email is not configured yet. Add RESEND_API_KEY, EMAIL_FROM, and AUTH_JWT_SECRET to backend/.env.',
    };
  }

  const baseUrl = (appUrl || process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
  const resetLink = `${baseUrl}/?resetToken=${encodeURIComponent(resetToken)}`;

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject: 'Password Reset — Scheme Discovery & Application Planning Agent',
      text: [
        'We received a request to reset your password.',
        '',
        `Reset token: ${resetToken}`,
        `Or open this link: ${resetLink}`,
        '',
        'This token expires in 30 minutes. If you did not request this, ignore this email.',
      ].join('\n'),
    }),
  });

  if (!response.ok) {
    return {
      sent: false,
      emailConfigured: true,
      reason: `Email provider returned HTTP ${response.status}.`,
    };
  }

  return { sent: true, emailConfigured: true };
}
