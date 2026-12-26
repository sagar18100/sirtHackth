import express from 'express';
import { z } from 'zod';
import { Scheme } from '../models/Scheme.js';
import { runAgentOrchestrator } from '../services/agentOrchestrator.js';

const router = express.Router();

const AgentRunSchema = z.object({
  query: z.string().max(1000).default(''),
  activeSchemeSlug: z.string().nullable().optional(),
  answers: z.record(z.unknown()).default({}),
  preferredLanguage: z.enum(['en', 'hi']).default('en'),
});

// POST /api/agent/run — Bounded Gemini tool-calling orchestrator with live tool trace
router.post('/run', async (req, res, next) => {
  try {
    const body = AgentRunSchema.parse(req.body || {});
    const schemes = await Scheme.find({}).lean();
    const result = await runAgentOrchestrator(schemes, body);
    return res.json(result);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid agent request payload', details: err.errors });
    }
    return next(err);
  }
});

export default router;
