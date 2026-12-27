import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
import schemesRouter from './routes/schemes.js';
import voiceRouter from './routes/voice.js';
import evaluationRouter from './routes/evaluation.js';
import agentRouter from './routes/agent.js';
import ocrRouter from './routes/ocr.js';
import authRouter from './routes/auth.js';
import userDataRouter from './routes/userData.js';
import { createRateLimiter } from './middleware/rateLimiter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  const aiAgentLimiter = createRateLimiter({
    windowMs: 60_000,
    max: Number(process.env.RATE_LIMIT_AGENT_MAX) || 20,
    message: 'Too many AI agent requests. Please wait a minute and try again.',
  });
  const voiceLimiter = createRateLimiter({
    windowMs: 60_000,
    max: Number(process.env.RATE_LIMIT_VOICE_MAX) || 25,
    message: 'Too many voice requests. Please wait a minute and try again.',
  });
  const schemeAiLimiter = createRateLimiter({
    windowMs: 60_000,
    max: Number(process.env.RATE_LIMIT_CHECK_MAX) || 25,
    message: 'Too many scheme check requests. Please wait a minute and try again.',
  });
  const ocrLimiter = createRateLimiter({
    windowMs: 60_000,
    max: Number(process.env.RATE_LIMIT_OCR_MAX) || 10,
    message: 'Too many document OCR requests. Please wait a minute and try again.',
  });
  const authLimiter = createRateLimiter({
    windowMs: 60_000,
    max: Number(process.env.RATE_LIMIT_AUTH_MAX) || 20,
    message: 'Too many authentication attempts. Please wait a minute and try again.',
  });

  const rawOrigins = process.env.CORS_ORIGIN || '*';
  const corsOrigin =
    rawOrigins === '*'
      ? '*'
      : rawOrigins.split(',').map((o) => o.trim()).filter(Boolean);
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'scheme-discovery-agent-backend' });
  });

  app.use('/api/schemes/:slug/check', schemeAiLimiter);
  app.use('/api/schemes/:slug/adaptive-turn', schemeAiLimiter);
  app.use('/api/schemes', schemesRouter);
  app.use('/api/voice-assistant', voiceLimiter, voiceRouter);
  app.use('/api/evaluation', evaluationRouter);
  app.use('/api/agent', aiAgentLimiter, agentRouter);
  app.use('/api/ocr', ocrLimiter, ocrRouter);
  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/user', userDataRouter);

  app.use((err, _req, res, _next) => {
    console.error('Unhandled backend error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  const port = Number(process.env.PORT) || 5000;
  connectDB()
    .then(() => {
      const app = createApp();
      const server = app.listen(port, () => {
        console.log(`Backend server listening on http://localhost:${port}`);
      });

      server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          console.error(
            `Port ${port} is already in use. Close any other backend terminal running on port ${port}, or free it in PowerShell and retry.`
          );
        } else {
          console.error('Backend server error:', err.message);
        }
        process.exit(1);
      });

      const shutdown = () => {
        server.close(() => process.exit(0));
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('Failed to start backend server:', err.message);
      process.exit(1);
    });
}
