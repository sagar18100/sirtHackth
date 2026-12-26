import { isForbiddenPiiField } from '../validation/schemeSchema.js';
import { NOT_FOUND_OFFICIAL } from '../validation/schemeSchema.js';
import { getQuestionsForRules } from './questionBank.js';

const UNKNOWN_TOKENS = new Set([
  'unknown',
  'unsure',
  'not sure',
  'not_sure',
  'dont know',
  "don't know",
  'i dont know',
  "i don't know",
  'idk',
  'पता नहीं',
  'मुझे नहीं पता',
  'नहीं पता',
]);

export function isUnknownAnswer(val) {
  if (typeof val !== 'string') return false;
  return UNKNOWN_TOKENS.has(val.trim().toLowerCase());
}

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

function compareValues(operator, rawAnswer, value) {
  switch (operator) {
    case 'boolean': {
      const userBool = normalizeBoolean(rawAnswer);
      const expectedBool = normalizeBoolean(value);
      if (userBool === null || expectedBool === null) return { valid: false };
      return { valid: true, passed: userBool === expectedBool };
    }
    case 'eq':
      return { valid: true, passed: normalizeComparable(rawAnswer) === normalizeComparable(value) };
    case 'neq':
      return { valid: true, passed: normalizeComparable(rawAnswer) !== normalizeComparable(value) };
    case 'lt':
    case 'lte':
    case 'gt':
    case 'gte': {
      const userNum = normalizeNumber(rawAnswer);
      const expectedNum = normalizeNumber(value);
      if (userNum === null || expectedNum === null) return { valid: false };
      if (operator === 'lt') return { valid: true, passed: userNum < expectedNum };
      if (operator === 'lte') return { valid: true, passed: userNum <= expectedNum };
      if (operator === 'gt') return { valid: true, passed: userNum > expectedNum };
      return { valid: true, passed: userNum >= expectedNum };
    }
    case 'in': {
      const allowed = Array.isArray(value)
        ? value.map(normalizeComparable)
        : [normalizeComparable(value)];
      return { valid: true, passed: allowed.includes(normalizeComparable(rawAnswer)) };
    }
    case 'not_in': {
      const blocked = Array.isArray(value)
        ? value.map(normalizeComparable)
        : [normalizeComparable(value)];
      return { valid: true, passed: !blocked.includes(normalizeComparable(rawAnswer)) };
    }
    default:
      return { valid: false };
  }
}

/**
 * Evaluates a single rule against a user's answer in plain JavaScript.
 * Never treats "I don't know" as yes or no.
 * Checks rule.exceptions[] before declaring a rule failed.
 */
export function evaluateSingleRule(rule, rawAnswer, allAnswers = null) {
  if (isForbiddenPiiField(rule.field)) {
    return {
      outcome: 'missing',
      reasonEn: `Blocked sensitive field "${rule.field}" (never requested).`,
      reasonHi: `संवेदनशील फ़ील्ड "${rule.field}" अवरुद्ध किया गया है।`,
      exceptionApplied: null,
      pendingExceptionFields: [],
    };
  }

  if (isUnknownAnswer(rawAnswer)) {
    return {
      outcome: 'unknown',
      reasonEn: `Marked unknown ("I don't know") for: ${rule.condition || rule.labelEn || rule.field}.`,
      reasonHi: `"${rule.labelHi || rule.field}" की जानकारी उपलब्ध नहीं ("पता नहीं")।`,
      exceptionApplied: null,
      pendingExceptionFields: [],
    };
  }

  if (isMissingAnswer(rawAnswer)) {
    return {
      outcome: 'missing',
      reasonEn: rule.condition || rule.labelEn || `Missing information for "${rule.field}".`,
      reasonHi: rule.labelHi || `"${rule.field}" के लिए जानकारी आवश्यक है।`,
      exceptionApplied: null,
      pendingExceptionFields: [],
    };
  }

  const cmp = compareValues(rule.operator, rawAnswer, rule.value);
  if (!cmp.valid) {
    return {
      outcome: 'missing',
      reasonEn: `Could not evaluate "${rule.field}" (invalid value format for ${rule.operator}).`,
      reasonHi: `"${rule.field}" की जांच नहीं हो सकी (अमान्य मान प्रारूप)।`,
      exceptionApplied: null,
      pendingExceptionFields: [],
    };
  }

  if (cmp.passed) {
    return {
      outcome: 'pass',
      reasonEn: `Met: ${rule.condition || rule.labelEn || `${rule.field} ${rule.operator} ${JSON.stringify(rule.value)}`}`,
      reasonHi: `पूर्ण: ${rule.labelHi || `${rule.field} ${rule.operator} ${JSON.stringify(rule.value)}`}`,
      exceptionApplied: null,
      pendingExceptionFields: [],
    };
  }

  // Rule failed initially — check official exceptions before declaring Not Eligible
  const exceptions = Array.isArray(rule.exceptions) ? rule.exceptions : [];
  const safeAnswers = allAnswers && typeof allAnswers === 'object' ? allAnswers : {};
  const pendingExceptionFields = [];
  const unknownExceptionFields = [];

  for (const ex of exceptions) {
    if (!ex?.field || isForbiddenPiiField(ex.field)) continue;
    const exAnswer = safeAnswers[ex.field];

    if (isUnknownAnswer(exAnswer)) {
      unknownExceptionFields.push(ex.field);
      continue;
    }
    if (isMissingAnswer(exAnswer)) {
      pendingExceptionFields.push(ex.field);
      continue;
    }

    const exCmp = compareValues(ex.operator, exAnswer, ex.value);
    if (exCmp.valid && exCmp.passed) {
      if (ex.waivesRule) {
        return {
          outcome: 'pass',
          reasonEn: `Met via official exception: ${ex.description}`,
          reasonHi: `आधिकारिक अपवाद के तहत पूर्ण: ${ex.descriptionHi || ex.description}`,
          exceptionApplied: ex,
          pendingExceptionFields: [],
        };
      }
      if (ex.overrideValue !== undefined) {
        const relaxedCmp = compareValues(rule.operator, rawAnswer, ex.overrideValue);
        if (relaxedCmp.valid && relaxedCmp.passed) {
          return {
            outcome: 'pass',
            reasonEn: `Met via official relaxation (${ex.description}; threshold adjusted to ${ex.overrideValue}, provided: ${rawAnswer})`,
            reasonHi: `आधिकारिक छूट के तहत पूर्ण (${ex.descriptionHi || ex.description}; सीमा ${ex.overrideValue}, दिया गया मान: ${rawAnswer})`,
            exceptionApplied: ex,
            pendingExceptionFields: [],
          };
        }
      }
    }
  }

  if (pendingExceptionFields.length > 0) {
    return {
      outcome: 'missing',
      reasonEn: `Need to check official exception (${pendingExceptionFields.join(', ')}) before ruling out: ${rule.condition || rule.labelEn || rule.field}.`,
      reasonHi: `अपात्र घोषित करने से पहले आधिकारिक अपवाद (${pendingExceptionFields.join(', ')}) की जांच आवश्यक है।`,
      exceptionApplied: null,
      pendingExceptionFields,
    };
  }

  if (unknownExceptionFields.length > 0) {
    return {
      outcome: 'unknown',
      reasonEn: `Cannot confirm official exception (${unknownExceptionFields.join(', ')}) for: ${rule.condition || rule.labelEn || rule.field}.`,
      reasonHi: `"${rule.labelHi || rule.field}" के आधिकारिक अपवाद (${unknownExceptionFields.join(', ')}) की पुष्टि नहीं हो सकी।`,
      exceptionApplied: null,
      pendingExceptionFields: [],
    };
  }

  return {
    outcome: 'fail',
    reasonEn: `Not met: ${rule.condition || rule.labelEn || `${rule.field} must satisfy ${rule.operator} ${JSON.stringify(rule.value)}`} (provided: ${String(rawAnswer)})`,
    reasonHi: `पूर्ण नहीं: ${rule.labelHi || `${rule.field} के लिए शर्त ${rule.operator} ${JSON.stringify(rule.value)} आवश्यक है`} (दिया गया मान: ${String(rawAnswer)})`,
    exceptionApplied: null,
    pendingExceptionFields: [],
  };
}

/**
 * Deterministic JavaScript eligibility evaluator (NO AI).
 * Returns strictly:
 * - status: 'Eligible' | 'Not Eligible' | 'Cannot Determine'
 * - reasonsEn, reasonsHi
 * - citedRules (with sourceUrl, supportingText, lastCheckedDate, exceptionApplied)
 * - failedRules
 * - missingFields (unanswered + unknown)
 * - unknownFields (explicitly marked "I don't know")
 * - pendingExceptionFields
 * - unresolvedRules (rules still needing an answer or exception check)
 * - nextQuestions (empty once Not Eligible or no unanswered rules remain)
 */
export function evaluateEligibility(rules = [], answers = {}, schemeMeta = null) {
  const safeAnswers = answers && typeof answers === 'object' ? answers : {};
  const fallbackUrl = schemeMeta?.officialUrl || NOT_FOUND_OFFICIAL;

  const citedRules = [];
  const failedRules = [];
  const failedReasonsEn = [];
  const failedReasonsHi = [];
  const passedReasonsEn = [];
  const passedReasonsHi = [];
  const missingReasonsEn = [];
  const missingReasonsHi = [];
  const missingFields = [];
  const unknownFields = [];
  const pendingExceptionFields = [];
  const unresolvedRules = [];

  for (const rule of rules) {
    const rawAnswer = safeAnswers[rule.field];
    const result = evaluateSingleRule(rule, rawAnswer, safeAnswers);
    const supportingText = rule.supportingText || rule.quote || NOT_FOUND_OFFICIAL;
    const sourceUrl = rule.sourceUrl || fallbackUrl;
    const lastCheckedDate = rule.lastCheckedDate || null;

    const cited = {
      field: rule.field,
      condition: rule.condition || rule.labelEn || rule.field,
      operator: rule.operator,
      expectedValue: rule.value,
      userValue: isMissingAnswer(rawAnswer) ? null : rawAnswer,
      outcome: result.outcome,
      quote: supportingText,
      supportingText,
      sourceUrl,
      lastCheckedDate,
      exceptions: Array.isArray(rule.exceptions) ? rule.exceptions : [],
      exceptionApplied: result.exceptionApplied || null,
      labelEn: rule.labelEn || rule.condition || rule.field,
      labelHi: rule.labelHi || rule.condition || rule.field,
    };
    citedRules.push(cited);

    if (result.outcome === 'fail') {
      failedRules.push(cited);
      failedReasonsEn.push(result.reasonEn);
      failedReasonsHi.push(result.reasonHi);
    } else if (result.outcome === 'pass') {
      passedReasonsEn.push(result.reasonEn);
      passedReasonsHi.push(result.reasonHi);
    } else if (result.outcome === 'unknown') {
      missingReasonsEn.push(result.reasonEn);
      missingReasonsHi.push(result.reasonHi);
      if (!unknownFields.includes(rule.field)) unknownFields.push(rule.field);
      if (!missingFields.includes(rule.field)) missingFields.push(rule.field);
      unresolvedRules.push(rule);
    } else {
      missingReasonsEn.push(result.reasonEn);
      missingReasonsHi.push(result.reasonHi);
      if (result.pendingExceptionFields?.length > 0) {
        for (const ef of result.pendingExceptionFields) {
          if (!pendingExceptionFields.includes(ef)) pendingExceptionFields.push(ef);
          if (!missingFields.includes(ef)) missingFields.push(ef);
        }
        unresolvedRules.push({
          ...rule,
          pendingExceptionFields: result.pendingExceptionFields,
        });
      } else {
        if (!missingFields.includes(rule.field)) missingFields.push(rule.field);
        unresolvedRules.push(rule);
      }
    }
  }

  let status;
  let reasonsEn;
  let reasonsHi;

  if (failedReasonsEn.length > 0) {
    status = 'Not Eligible';
    reasonsEn = failedReasonsEn;
    reasonsHi = failedReasonsHi;
  } else if (missingFields.length > 0) {
    status = 'Cannot Determine';
    reasonsEn = missingReasonsEn;
    reasonsHi = missingReasonsHi;
  } else {
    status = 'Eligible';
    reasonsEn = passedReasonsEn;
    reasonsHi = passedReasonsHi;
  }

  // Build next questions ONLY from unresolved non-unknown rules (stop early on Not Eligible!)
  let nextQuestions = [];
  if (status !== 'Not Eligible') {
    const exceptionRulesToAsk = [];
    for (const rule of rules) {
      for (const ex of rule.exceptions || []) {
        if (pendingExceptionFields.includes(ex.field)) {
          exceptionRulesToAsk.push({
            field: ex.field,
            operator: ex.operator,
            value: ex.value,
            labelEn: ex.description,
            labelHi: ex.descriptionHi || ex.description,
          });
        }
      }
    }
    const baseQuestions = getQuestionsForRules([...exceptionRulesToAsk, ...rules], safeAnswers);
    nextQuestions = baseQuestions.filter((q) => !unknownFields.includes(q.field));
  }

  return {
    status,
    reasonsEn,
    reasonsHi,
    citedRules,
    failedRules,
    missingFields,
    unknownFields,
    pendingExceptionFields,
    unresolvedRules,
    nextQuestions,
  };
}
