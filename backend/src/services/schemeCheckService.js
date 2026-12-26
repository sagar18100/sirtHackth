import { fetchSchemeLive } from './liveFetcher.js';
import { extractRulesWithGemini } from './aiExtractor.js';
import {
  compareRulesWithSaved,
  evaluateEligibility,
  buildPersonalisedChecklist,
  getQuestionsForRules,
} from '../engine/index.js';

/**
 * Runs Step 2-6 of the Agent Flow for a clicked scheme:
 * 1. Fetch official URL live (<=10s, scheme name + eligibility section check).
 * 2. Extract rules via Gemini with exact quote verification.
 * 3. Compare with MongoDB record (warn + show both if changed; fallback if failed).
 */
export async function runLiveSchemeCheck(savedScheme, deps = {}) {
  const fetcher = deps.fetchSchemeLive || fetchSchemeLive;
  const extractor = deps.extractRulesWithGemini || extractRulesWithGemini;

  const fetchResult = await fetcher(savedScheme);
  if (!fetchResult.ok) {
    return compareRulesWithSaved(savedScheme, fetchResult);
  }

  const aiResult = await extractor(fetchResult.text, savedScheme);
  const comparison = compareRulesWithSaved(savedScheme, aiResult);

  return {
    ...comparison,
    fetchedAt: fetchResult.fetchedAt,
    liveDates: aiResult.ok
      ? { startDate: aiResult.startDate, lastDate: aiResult.lastDate }
      : null,
  };
}

/**
 * Runs deterministic JS evaluation against saved rules (and live rules too if changed),
 * computes minimal remaining questions, and builds personalised checklist.
 */
export function evaluateSchemeWithAnswers(savedScheme, comparison, answers = {}) {
  const savedEvaluation = evaluateEligibility(savedScheme.rules, answers, savedScheme);

  let liveEvaluation = null;
  let combinedQuestions = savedEvaluation.nextQuestions;

  if (comparison?.hasChanges && Array.isArray(comparison.liveRulesForComparison)) {
    liveEvaluation = evaluateEligibility(
      comparison.liveRulesForComparison,
      answers,
      savedScheme
    );

    const combinedRules = [...savedScheme.rules, ...comparison.liveRulesForComparison];
    const unionQuestions = getQuestionsForRules(combinedRules, answers).filter(
      (q) =>
        !savedEvaluation.unknownFields.includes(q.field) &&
        !liveEvaluation.unknownFields.includes(q.field)
    );
    combinedQuestions =
      savedEvaluation.status === 'Not Eligible' && liveEvaluation.status === 'Not Eligible'
        ? []
        : unionQuestions;
  }

  const checklist = buildPersonalisedChecklist(
    savedScheme,
    savedEvaluation,
    comparison,
    answers
  );

  return {
    savedEvaluation,
    liveEvaluation,
    nextQuestions: combinedQuestions,
    checklist,
  };
}
