import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { SavedChecklist } from '../models/SavedChecklist.js';
import { SavedEvalReport } from '../models/SavedEvalReport.js';

const router = express.Router();

const SaveChecklistSchema = z.object({
  schemeSlug: z.string().min(1),
  schemeName: z.string().min(1).max(240),
  verdict: z.string().min(1).max(60),
  approved: z.boolean().default(false),
  approvedAt: z.string().nullable().optional(),
  completedCount: z.number().int().min(0).default(0),
  totalCount: z.number().int().min(0).default(0),
  startDate: z.string().optional().default('Not found in official source'),
  lastDate: z.string().optional().default('Not found in official source'),
  officialUrl: z.string().optional().default(''),
  portalUrl: z.string().optional().default(''),
  items: z.array(z.any()).default([]),
});

const SaveEvalReportSchema = z.object({
  title: z.string().min(1).max(160),
  mode: z.string().optional().default('deterministic_adaptive_eval'),
  totalProfiles: z.number().int().min(0).default(0),
  passedCount: z.number().int().min(0).default(0),
  failedCount: z.number().int().min(0).default(0),
  livePassedCount: z.number().int().nullable().optional(),
  snapshot: z.any().optional().default({}),
});

router.use(requireAuth);

// GET /api/user/checklists
router.get('/checklists', async (req, res, next) => {
  try {
    const items = await SavedChecklist.find({ userId: req.user.id })
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();
    return res.json({ checklists: items });
  } catch (err) {
    return next(err);
  }
});

// POST /api/user/checklists
router.post('/checklists', async (req, res, next) => {
  try {
    const body = SaveChecklistSchema.parse(req.body || {});
    const saved = await SavedChecklist.findOneAndUpdate(
      { userId: req.user.id, schemeSlug: body.schemeSlug },
      { $set: { ...body, userId: req.user.id } },
      { upsert: true, new: true, runValidators: true }
    ).lean();
    return res.status(201).json({ checklist: saved });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || 'Invalid checklist payload.' });
    }
    return next(err);
  }
});

// DELETE /api/user/checklists/:id
router.delete('/checklists/:id', async (req, res, next) => {
  try {
    await SavedChecklist.deleteOne({ _id: req.params.id, userId: req.user.id });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// GET /api/user/eval-reports
router.get('/eval-reports', async (req, res, next) => {
  try {
    const items = await SavedEvalReport.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    return res.json({ reports: items });
  } catch (err) {
    return next(err);
  }
});

// POST /api/user/eval-reports
router.post('/eval-reports', async (req, res, next) => {
  try {
    const body = SaveEvalReportSchema.parse(req.body || {});
    const saved = await SavedEvalReport.create({
      ...body,
      userId: req.user.id,
    });
    return res.status(201).json({ report: saved });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || 'Invalid eval report payload.' });
    }
    return next(err);
  }
});

// DELETE /api/user/eval-reports/:id
router.delete('/eval-reports/:id', async (req, res, next) => {
  try {
    await SavedEvalReport.deleteOne({ _id: req.params.id, userId: req.user.id });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
