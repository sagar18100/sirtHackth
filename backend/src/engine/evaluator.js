import { isForbiddenPiiField } from '../validation/schemeSchema.js';
import { getQuestionsForRules } from './questionBank.js';

function isMissingAnswer(val) {
  return val === undefined || val === null || val === '';
}

function normalizeBoolean(val) {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === 'true' || low === 'yes' || low === '1') return true;
    if (low === 'false' || low === 'no' || low === '0') return false;
  }
  if (typeof val === 'number') {
    if (val === 1) return true;
    if (val === 0) return false;
  }
  return null;
}

function normalizeNumber(val) {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (!Number.isNaN(n)) return n;
  }
  return null;
}

function normalizeComparable(val) {
  if (typeof val === 'string') return val.trim().toLowerCase();
  return val;
}

/**
 * Evaluates a single rule against a user's answer in plain JavaScript.
 * Returns { outcome: 'pass' | 'fail' | 'missing', reasonEn, reasonHi }.
 */
export function evaluateSingleRule(rule, rawAnswer) {
  if (isForbiddenPiiField(rule.field)) {
    return {
      outcome: 'missing',
      reasonEn: `Blocked sensitive field "${rule.field}" (never requested).`,
      reasonHi: `संवेदनशील फ़ील्ड "${rule.field}" अवरुद्ध किया गया है।`,
    };
  }

  if (isMissingAnswer(rawAnswer)) {
    return {
      outcome: 'missing',
      reasonEn: rule.labelEn || `Missing information for "${rule.field}".`,
      reasonHi: rule.labelHi || `"${rule.field}" के लिए जानकारी आवश्यक है।`,
    };
  }

  const { operator, value } = rule;
  let passed = false;

  switch (operator) {
    case 'boolean': {
      const userBool = normalizeBoolean(rawAnswer);
      const expectedBool = normalizeBoolean(value);
      if (userBool === null || expectedBool === null) {
        return {
          outcome: 'missing',
          reasonEn: `Invalid yes/no value for "${rule.field}".`,
          reasonHi: `"${rule.field}" के लिए अमान्य हाँ/नहीं मान।`,
        };
      }
      passed = userBool === expectedBool;
      break;
    }
    case 'eq': {
      passed = normalizeComparable(rawAnswer) === normalizeComparable(value);
      break;
    }
    case 'neq': {
      passed = normalizeComparable(rawAnswer) !== normalizeComparable(value);
      break;
    }
    case 'lt':
    case 'lte':
    case 'gt':
    case 'gte': {
      const userNum = normalizeNumber(rawAnswer);
      const expectedNum = normalizeNumber(value);
      if (userNum === null || expectedNum === null) {
        return {
          outcome: 'missing',
          reasonEn: `Numeric value required for "${rule.field}".`,
          reasonHi: `"${rule.field}" के लिए संख्यात्मक मान आवश्यक है।`,
        };
      }
      if (operator === 'lt') passed = userNum < expectedNum;
      if (operator === 'lte') passed = userNum <= expectedNum;
      if (operator === 'gt') passed = userNum > expectedNum;
      if (operator === 'gte') passed = userNum >= expectedNum;
      break;
    }
    case 'in': {
      const allowed = Array.isArray(value) ? value.map(normalizeComparable) : [normalizeComparable(value)];
      passed = allowed.includes(normalizeComparable(rawAnswer));
      break;
    }
    case 'not_in': {
      const blocked = Array.isArray(value) ? value.map(normalizeComparable) : [normalizeComparable(value)];
      passed = !blocked.includes(normalizeComparable(rawAnswer));
      break;
    }
    default: {
      return {
        outcome: 'missing',
        reasonEn: `Unsupported operator "${operator}" for "${rule.field}".`,
        reasonHi: `"${rule.field}" के लिए असमर्थित ऑपरेटर "${operator}"।`,
      };
    }
  }

  if (passed) {
    return {
      outcome: 'pass',
      reasonEn: `Met: ${rule.labelEn || `${rule.field} ${operator} ${JSON.stringify(value)}`}`,
      reasonHi: `पूर्ण: ${rule.labelHi || `${rule.field} ${operator} ${JSON.stringify(value)}`}`,
    };
  }

  return {
    outcome: 'fail',
    reasonEn: `Not met: ${rule.labelEn || `${rule.field} must satisfy ${operator} ${JSON.stringify(value)}`} (provided: ${String(rawAnswer)})`,
    reasonHi: `पूर्ण नहीं: ${rule.labelHi || `${rule.field} के लिए शर्त ${operator} ${JSON.stringify(value)} आवश्यक है`} (दिया गया मान: ${String(rawAnswer)})`,
  };
}

/**
 * Deterministic JavaScript eligibility evaluator (NO AI).
 * Returns strictly:
 * - status: 'Eligible' | 'Not eligible' | 'Need more information'
 * - reasonsEn, reasonsHi
 * - citedRules
 * - missingFields
 * - nextQuestions (empty once Not eligible or all answered)
 */
export function evaluateEligibility(rules = [], answers = {}) {
  const safeAnswers = answers && typeof answers === 'object' ? answers : {};
  const citedRules = [];
  const failedReasonsEn = [];
  const failedReasonsHi = [];
  const passedReasonsEn = [];
  const passedReasonsHi = [];
  const missingReasonsEn = [];
  const missingReasonsHi = [];
  const missingFields = [];

  for (const rule of rules) {
    const rawAnswer = safeAnswers[rule.field];
    const result = evaluateSingleRule(rule, rawAnswer);

    citedRules.push({
      field: rule.field,
      operator: rule.operator,
      expectedValue: rule.value,
      userValue: isMissingAnswer(rawAnswer) ? null : rawAnswer,
      outcome: result.outcome,
      quote: rule.quote,
      labelEn: rule.labelEn || rule.field,
      labelHi: rule.labelHi || rule.field,
    });

    if (result.outcome === 'fail') {
      failedReasonsEn.push(result.reasonEn);
      failedReasonsHi.push(result.reasonHi);
    } else if (result.outcome === 'pass') {
      passedReasonsEn.push(result.reasonEn);
      passedReasonsHi.push(result.reasonHi);
    } else {
      missingReasonsEn.push(result.reasonEn);
      missingReasonsHi.push(result.reasonHi);
      if (!missingFields.includes(rule.field)) {
        missingFields.push(rule.field);
      }
    }
  }

  let status;
  let reasonsEn;
  let reasonsHi;

  if (failedReasonsEn.length > 0) {
    status = 'Not eligible';
    reasonsEn = failedReasonsEn;
    reasonsHi = failedReasonsHi;
  } else if (missingFields.length > 0) {
    status = 'Need more information';
    reasonsEn = missingReasonsEn;
    reasonsHi = missingReasonsHi;
  } else {
    status = 'Eligible';
    reasonsEn = passedReasonsEn;
    reasonsHi = passedReasonsHi;
  }

  // Ask only remaining needed questions; if already Not eligible, no further questions needed
  const nextQuestions =
    status === 'Not eligible' ? [] : getQuestionsForRules(rules, safeAnswers);

  return {
    status,
    reasonsEn,
    reasonsHi,
    citedRules,
    missingFields,
    nextQuestions,
  };
}
