import express from 'express';
import { z } from 'zod';
import { Scheme } from '../models/Scheme.js';
import { isForbiddenPiiField } from '../validation/schemeSchema.js';
import {
  runLiveSchemeCheck,
  evaluateSchemeWithAnswers,
} from '../services/schemeCheckService.js';

const router = express.Router();

const EvaluateBodySchema = z.object({
  answers: z.record(z.unknown()).default({}),
  comparison: z.any().optional(),
});

function sanitizeAnswers(rawAnswers) {
  const clean = {};
  for (const [key, val] of Object.entries(rawAnswers || {})) {
    if (!isForbiddenPiiField(key)) {
      clean[key] = val;
    }
  }
  return clean;
}

function serializeScheme(doc) {
  return {
    slug: doc.slug,
    name: doc.name,
    nameHi: doc.nameHi,
    category: doc.category,
    officialUrl: doc.officialUrl,
    portalUrl: doc.portalUrl || 'Not found',
    sourceLanguage: doc.sourceLanguage || 'en',
    rules: doc.rules || [],
    benefits: doc.benefits || 'Not found',
    benefitsHi: doc.benefitsHi || 'नहीं मिला',
    documents: doc.documents?.length ? doc.documents : ['Not found'],
    documentsHi: doc.documentsHi?.length ? doc.documentsHi : ['नहीं मिला'],
    startDate: doc.startDate || 'Not found',
    lastDate: doc.lastDate || 'Not found',
    lastVerified: doc.lastVerified || null,
    verified: Boolean(doc.verified),
    machineTranslatedHi: doc.machineTranslatedHi !== false,
  };
}

// GET /api/schemes?category=Students
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.category) {
      filter.category = String(req.query.category);
    }
    const docs = await Scheme.find(filter).sort({ category: 1, name: 1 }).lean();
    res.json({
      schemes: docs.map(serializeScheme),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/schemes/:slug
router.get('/:slug', async (req, res, next) => {
  try {
    const doc = await Scheme.findOne({ slug: req.params.slug }).lean();
    if (!doc) {
      return res.status(404).json({ error: 'Scheme not found' });
    }
    return res.json({ scheme: serializeScheme(doc) });
  } catch (err) {
    next(err);
  }
});

// POST /api/schemes/:slug/check — Live fetch + Gemini extraction + rule diff + initial evaluation
router.post('/:slug/check', async (req, res, next) => {
  try {
    const doc = await Scheme.findOne({ slug: req.params.slug }).lean();
    if (!doc) {
      return res.status(404).json({ error: 'Scheme not found' });
    }

    const body = EvaluateBodySchema.parse(req.body || {});
    const answers = sanitizeAnswers(body.answers);
    const scheme = serializeScheme(doc);

    const comparison = await runLiveSchemeCheck(scheme);
    const evaluation = evaluateSchemeWithAnswers(scheme, comparison, answers);

    return res.json({
      scheme,
      comparison,
      evaluation,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid request payload', details: err.errors });
    }
    return next(err);
  }
});

// POST /api/schemes/:slug/evaluate — Deterministic JS evaluation when user answers questions
router.post('/:slug/evaluate', async (req, res, next) => {
  try {
    const doc = await Scheme.findOne({ slug: req.params.slug }).lean();
    if (!doc) {
      return res.status(404).json({ error: 'Scheme not found' });
    }

    const body = EvaluateBodySchema.parse(req.body || {});
    const answers = sanitizeAnswers(body.answers);
    const scheme = serializeScheme(doc);

    const evaluation = evaluateSchemeWithAnswers(scheme, body.comparison || null, answers);

    return res.json({
      scheme,
      evaluation,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid request payload', details: err.errors });
    }
    return next(err);
  }
});

export default router;
