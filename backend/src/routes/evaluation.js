import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

const router = express.Router();

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return null;
  }
}

// GET /api/evaluation — Serves deterministic + optional live Gemini evaluation reports & corpus summary
router.get('/', (_req, res) => {
  const evaluation = readJsonIfExists(path.join(backendRoot, 'eval', 'report.json'));
  const liveEvaluation = readJsonIfExists(path.join(backendRoot, 'eval', 'live-report.json'));
  const corpus = readJsonIfExists(path.join(backendRoot, 'corpus', 'report.json'));

  if (!evaluation) {
    return res.status(404).json({
      error: 'Evaluation report has not been generated yet. Run "node scripts/runEvaluation.js" in backend/.',
    });
  }

  return res.json({
    evaluation,
    liveEvaluation,
    corpus,
  });
});

export default router;
