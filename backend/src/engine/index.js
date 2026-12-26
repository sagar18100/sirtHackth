export { QUESTION_BANK, getQuestionsForRules } from './questionBank.js';
export { evaluateSingleRule, evaluateEligibility, isUnknownAnswer } from './evaluator.js';
export { compareRulesWithSaved, formatVerificationStatus } from './ruleComparator.js';
export { buildPersonalisedChecklist } from './checklistBuilder.js';
export {
  extractDiscoveryHints,
  matchSchemesForUser,
  findAlternativeSchemes,
} from './schemeMatcher.js';
