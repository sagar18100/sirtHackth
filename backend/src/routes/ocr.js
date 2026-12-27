import express from 'express';
import { z } from 'zod';
import { Scheme } from '../models/Scheme.js';
import { verifyDocumentWithOcr } from '../services/documentOcr.js';

const router = express.Router();

// POST /api/ocr/verify-document — Optional, in-memory document pre-check (never stores files)
router.post('/verify-document', async (req, res, next) => {
  try {
    const schemeSlug = String(req.body?.schemeSlug || '').trim();
    if (!schemeSlug) {
      return res.status(400).json({ error: 'schemeSlug is required.' });
    }
    const doc = await Scheme.findOne({ slug: schemeSlug }).lean();
    if (!doc) {
      return res.status(404).json({ error: 'Scheme not found.' });
    }

    const result = await verifyDocumentWithOcr(req.body || {}, doc);
    return res.json(result);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid OCR verification payload.', details: err.errors });
    }
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
});

export default router;
