import tls from 'node:tls';

/**
 * Zero-dependency password-reset email sender.
 * Supports:
 *   1) Gmail / SMTP over TLS (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM)
 *   2) Resend HTTPS API (RESEND_API_KEY, EMAIL_FROM)
 * Never fakes delivery if email keys are missing.
 */
export function isSmtpConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function isResendConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export function isEmailConfigured() {
  return isSmtpConfigured() || isResendConfigured();
}

function sendSmtpEmail({ host, port, user, pass, from, to, subject, text }) {
  return new Promise((resolve, reject) => {
    const cleanPass = String(pass).replace(/\s+/g, '');
    const socket = tls.connect({ host, port: Number(port) || 465, servername: host });
    socket.setEncoding('utf-8');
    socket.setTimeout(15000, () => {
      socket.destroy();
      reject(new Error('SMTP connection timed out.'));
    });

    const msgId = `<${Date.now()}.${Math.random().toString(36).slice(2)}@scheme-agent.local>`;
    const emailData = [
      `From: ${from}`,
      `To: ${to}`,
      `Subject: ${subject}`,
      `Message-ID: ${msgId}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      '',
      text.replace(/\r?\n/g, '\r\n'),
      '',
      '.',
    ].join('\r\n');

    const commands = [
      `EHLO scheme-agent.local`,
      `AUTH LOGIN`,
      Buffer.from(user).toString('base64'),
      Buffer.from(cleanPass).toString('base64'),
      `MAIL FROM:<${from}>`,
      `RCPT TO:<${to}>`,
      `DATA`,
      emailData,
      `QUIT`,
    ];

    let step = -1;
    let buffer = '';
    let finished = false;

    const fail = (err) => {
      if (finished) return;
      finished = true;
      socket.destroy();
      reject(err);
    };

    const succeed = () => {
      if (finished) return;
      finished = true;
      socket.end();
      resolve({ sent: true, emailConfigured: true, provider: 'smtp' });
    };

    socket.on('error', (err) => fail(new Error(`SMTP error: ${err.message}`)));

    socket.on('data', (chunk) => {
      buffer += chunk;
      const lines = buffer.split('\r\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line) continue;
        // Multi-line SMTP response ends when 4th char is space (e.g. "250 OK" vs "250-SIZE")
        const isFinal = /^\d{3} /.test(line);
        if (!isFinal) continue;

        const code = Number(line.slice(0, 3));
        if (code >= 400) {
          return fail(new Error(`SMTP rejected step ${step} (${code}): ${line}`));
        }

        step += 1;
        if (step >= commands.length) {
          return succeed();
        }
        socket.write(`${commands[step]}\r\n`);
        if (commands[step] === 'QUIT') {
          return succeed();
        }
      }
    });
  });
}

export async function sendPasswordResetEmail({ to, resetToken, appUrl }) {
  if (!isEmailConfigured()) {
    return {
      sent: false,
      emailConfigured: false,
      reason:
        'Password reset email is not configured yet. Add SMTP_USER/SMTP_PASS (or RESEND_API_KEY) and AUTH_JWT_SECRET to backend/.env.',
    };
  }

  const baseUrl = (appUrl || process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
  const resetLink = `${baseUrl}/?resetToken=${encodeURIComponent(resetToken)}`;
  const subject = 'Password Reset — Scheme Discovery & Application Planning Agent';
  const text = [
    'We received a request to reset your password.',
    '',
    `Reset token: ${resetToken}`,
    `Or open this link: ${resetLink}`,
    '',
    'This token expires in 30 minutes. If you did not request this, ignore this email.',
  ].join('\n');

  // Prefer HTTPS email API (Resend, port 443) when configured — Render Free blocks outbound SMTP ports 465/587
  if (isResendConfigured()) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [to],
        subject,
        text,
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      return {
        sent: false,
        emailConfigured: true,
        provider: 'resend',
        reason: `Email provider returned HTTP ${response.status}${errBody ? `: ${errBody.slice(0, 140)}` : '.'}`,
      };
    }

    return { sent: true, emailConfigured: true, provider: 'resend' };
  }

  if (isSmtpConfigured()) {
    const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
    try {
      return await sendSmtpEmail({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: process.env.SMTP_PORT || 465,
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
        from,
        to,
        subject,
        text,
      });
    } catch (err) {
      return {
        sent: false,
        emailConfigured: true,
        provider: 'smtp',
        reason: `${err.message} (Note: Render Free tier blocks outbound SMTP ports 465/587 — set RESEND_API_KEY to send over HTTPS.)`,
      };
    }
  }

  return {
    sent: false,
    emailConfigured: false,
    reason: 'No email provider configured.',
  };
}
