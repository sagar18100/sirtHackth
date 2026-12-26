import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { isForbiddenPiiField } from '../validation/schemeSchema.js';
import { isUnknownAnswer } from '../engine/evaluator.js';
import { evaluateSchemeWithAnswers } from './schemeCheckService.js';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const AdaptiveExtractionSchema = z.object({
  extractedFacts: z.record(z.union([z.string(), z.number(), z.boolean()])).default({}),
  nextQuestionField: z.string().nullable().optional(),
  nextQuestionTextEn: z.string().nullable().optional(),
  nextQuestionTextHi: z.string().nullable().optional(),
  explanationEn: z.string().nullable().optional(),
  explanationHi: z.string().nullable().optional(),
});

function parseJsonSafe(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Deterministic fallback extractor when Gemini is unavailable or offline.
 * Extracts "unknown", yes/no, numbers, or select option matches cleanly.
 */
export function extractFactDeterministic(message, currentQuestion) {
  const text = String(message || '').trim();
  if (!text || !currentQuestion?.field) return {};
  if (isForbiddenPiiField(currentQuestion.field)) return {};

  const low = text.toLowerCase();
  if (
    isUnknownAnswer(low) ||
    /\b(i don'?t know|not sure|unsure|no idea|don'?t remember)\b/i.test(low) ||
    /(पता नहीं|नहीं पता|मालूम नहीं)/i.test(text)
  ) {
    return { [currentQuestion.field]: "I don't know" };
  }

  if (currentQuestion.type === 'boolean') {
    if (/\b(yes|yeah|yup|true|haan|ha|i am|we do|have)\b/i.test(low) || /^(हाँ|हां|जी)/.test(text)) {
      return { [currentQuestion.field]: true };
    }
    if (/\b(no|nope|false|nahi|not|never|don'?t have)\b/i.test(low) || /^(नहीं|ना)/.test(text)) {
      return { [currentQuestion.field]: false };
    }
    return {};
  }

  if (currentQuestion.type === 'number') {
    // Handle common Indian units like "2 lakh", "3.5 lakhs"
    const lakhMatch = low.match(/(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|लाख)/i);
    if (lakhMatch) {
      return { [currentQuestion.field]: Math.round(Number(lakhMatch[1]) * 100000) };
    }
    const numMatch = low.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    if (numMatch) {
      return { [currentQuestion.field]: Number(numMatch[0]) };
    }
    return {};
  }

  if (currentQuestion.type === 'select' && Array.isArray(currentQuestion.options)) {
    for (const opt of currentQuestion.options) {
      const val = String(opt.value || '').toLowerCase();
      const en = String(opt.labelEn || '').toLowerCase();
      if (low === val || low.includes(val.replace(/_/g, ' ')) || (en && low.includes(en.split(' ')[0]))) {
        return { [currentQuestion.field]: opt.value };
      }
    }
  }

  return {};
}

function buildAdaptivePrompt({ scheme, message, currentField, answers, remainingQuestions, preferredLanguage }) {
  const safeFields = remainingQuestions.map((q) => ({
    field: q.field,
    type: q.type,
    promptEn: q.promptEn,
    options: q.options?.map((o) => o.value),
  }));

  const ruleSummaries = (scheme.rules || []).map((r) => ({
    field: r.field,
    condition: r.condition || r.labelEn || r.field,
    operator: r.operator,
    value: r.value,
    exceptions: (r.exceptions || []).map((e) => ({
      field: e.field,
      description: e.description,
    })),
  }));

  return [
    'You are an adaptive government-scheme intake assistant.',
    'RULES:',
    '1. Extract ONLY facts explicitly stated in the user message. NEVER guess or assume.',
    '2. If the user says "I don\'t know", "not sure", or equivalent, set that field value to the exact string "I don\'t know".',
    '3. NEVER ask for or extract Aadhaar, PAN, bank account numbers, or IFSC.',
    '4. NEVER decide eligibility yourself — plain JS code evaluates rules strictly.',
    '5. Only pick nextQuestionField from remainingQuestions (never repeat already-answered fields).',
    '',
    `Scheme: ${scheme.name}`,
    `Preferred language: ${preferredLanguage === 'hi' ? 'Hindi (hi)' : 'English (en)'}`,
    `Rules: ${JSON.stringify(ruleSummaries)}`,
    `Already collected answers: ${JSON.stringify(answers)}`,
    `Currently asked field: ${currentField || 'none'}`,
    `Unanswered allowed fields: ${JSON.stringify(safeFields)}`,
    `User message: ${JSON.stringify(String(message || ''))}`,
    '',
    'Return ONLY valid JSON:',
    '{',
    '  "extractedFacts": { "<field>": <string | number | boolean> },',
    '  "nextQuestionField": "<field from Unanswered allowed fields, or null>",',
    '  "nextQuestionTextEn": "<single concise question in English, or null>",',
    '  "nextQuestionTextHi": "<single concise question in Hindi, or null>",',
    '  "explanationEn": "<short factual summary if no questions left, else null>",',
    '  "explanationHi": "<short factual Hindi summary if no questions left, else null>"',
    '}',
  ].join('\n');
}

function buildFallbackExplanation(evaluation, scheme, lang) {
  const isHi = lang === 'hi';
  if (evaluation.status === 'Eligible') {
    return isHi
      ? `आप ${scheme.nameHi} के सभी उद्धृत पात्रता मानदंड पूरे करते हैं। नीचे दस्तावेज़ चेकलिस्ट की समीक्षा कर उसे स्वीकृत करें।`
      : `You meet all cited official eligibility rules for ${scheme.name}. Please review and approve your personalized checklist below before visiting the official portal.`;
  }
  if (evaluation.status === 'Not Eligible') {
    const firstFail = (isHi ? evaluation.reasonsHi : evaluation.reasonsEn)?.[0] || '';
    return isHi
      ? `प्रदत्त जानकारी के आधार पर (आधिकारिक अपवाद जांचने के बाद) आप पात्र नहीं हैं। कारण: ${firstFail}`
      : `Based on your answers (after checking official exceptions), you are Not Eligible. Stopped early because: ${firstFail}`;
  }
  const missing = (evaluation.missingFields || []).join(', ');
  return isHi
    ? `अभी पात्रता तय नहीं हो सकी (Cannot Determine)। छूटी/अज्ञात जानकारी: ${missing}। कृपया आधिकारिक स्रोत पर पुष्टि करें।`
    : `Eligibility is Cannot Determine because the following required information is missing or unknown: ${missing}. Never guessed—please verify on the official portal.`;
}

function sanitizeExtractedFacts(rawFacts, allowedFieldsSet, existingAnswers) {
  const clean = {};
  for (const [key, val] of Object.entries(rawFacts || {})) {
    if (!allowedFieldsSet.has(key)) continue;
    if (isForbiddenPiiField(key)) continue;
    if (val === undefined || val === null || val === '') continue;
    // Never overwrite already-answered non-empty facts unless explicitly provided for that same field
    if (existingAnswers[key] !== undefined && existingAnswers[key] !== null && existingAnswers[key] !== '') {
      continue;
    }
    clean[key] = val;
  }
  return clean;
}

/**
 * Runs one adaptive Q&A turn:
 * 1. Extracts facts (or "I don't know") from typed free-text answer (Gemini + deterministic fallback)
 * 2. Evaluates eligibility deterministically in JS (checks exceptions, early stops on Not Eligible)
 * 3. Picks the SINGLE next best unresolved question (never repeats already-given facts)
 * 4. Explains the final verdict when done
 */
export async function runAdaptiveTurn(scheme, payload = {}, options = {}) {
  const message = String(payload.message || '').trim();
  const preferredLanguage = payload.preferredLanguage === 'hi' ? 'hi' : 'en';
  const currentField = payload.currentField ? String(payload.currentField) : null;
  const comparison = payload.comparison || null;
  const priorAnswers = payload.answers && typeof payload.answers === 'object' ? { ...payload.answers } : {};
  const askedFields = Array.isArray(payload.askedFields) ? [...new Set(payload.askedFields)] : [];

  // Strip any accidental PII keys from prior answers
  for (const key of Object.keys(priorAnswers)) {
    if (isForbiddenPiiField(key)) delete priorAnswers[key];
  }

  const preEval = evaluateSchemeWithAnswers(scheme, comparison, priorAnswers);
  const preQuestions = preEval.nextQuestions || [];
  const currentQuestion = preQuestions.find((q) => q.field === currentField) || preQuestions[0] || null;
  const allowedFields = new Set([
    ...preQuestions.map((q) => q.field),
    ...(scheme.rules || []).map((r) => r.field),
    ...(scheme.rules || []).flatMap((r) => (r.exceptions || []).map((e) => e.field)),
  ]);

  let extractedFacts = {};
  let aiPayload = null;
  let aiUsed = false;

  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
  const model = options.model ?? (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);
  const shouldCallAi = Boolean(options.client || apiKey);

  if (shouldCallAi && (message || preQuestions.length > 0)) {
    try {
      const ai = options.client || new GoogleGenAI({ apiKey });
      const prompt = buildAdaptivePrompt({
        scheme,
        message,
        currentField: currentQuestion?.field || currentField,
        answers: priorAnswers,
        remainingQuestions: preQuestions,
        preferredLanguage,
      });
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      });
      const rawText = typeof response?.text === 'function' ? response.text() : response?.text;
      aiPayload = AdaptiveExtractionSchema.parse(parseJsonSafe(rawText));
      extractedFacts = sanitizeExtractedFacts(aiPayload.extractedFacts, allowedFields, priorAnswers);
      aiUsed = true;
    } catch {
      aiUsed = false;
    }
  }

  // Deterministic fallback if user typed a reply and AI extracted nothing
  if (message && Object.keys(extractedFacts).length === 0 && currentQuestion) {
    extractedFacts = sanitizeExtractedFacts(
      extractFactDeterministic(message, currentQuestion),
      allowedFields,
      priorAnswers
    );
  }

  const updatedAnswers = { ...priorAnswers, ...extractedFacts };
  const updatedAsked = new Set(askedFields);
  for (const field of Object.keys(extractedFacts)) {
    updatedAsked.add(field);
  }

  // Deterministic JS verdict — AI NEVER overrides this
  const evaluation = evaluateSchemeWithAnswers(scheme, comparison, updatedAnswers);
  const savedStatus = evaluation.savedEvaluation.status;
  const remaining = (evaluation.nextQuestions || []).filter(
    (q) => !evaluation.savedEvaluation.unknownFields.includes(q.field)
  );

  // Stop early if Not Eligible or no unanswered non-unknown questions remain
  const done = savedStatus === 'Not Eligible' || remaining.length === 0;

  let nextQuestion = null;
  let assistantMessageEn = '';
  let assistantMessageHi = '';

  if (!done) {
    // Prioritize pending exception fields before ordinary rules
    const pendingEx = evaluation.savedEvaluation.pendingExceptionFields || [];
    const exceptionFirst = remaining.find((q) => pendingEx.includes(q.field));
    const aiPicked = aiPayload?.nextQuestionField
      ? remaining.find((q) => q.field === aiPayload.nextQuestionField)
      : null;

    const chosen = exceptionFirst || aiPicked || remaining[0];
    nextQuestion = {
      ...chosen,
      promptEn:
        aiPicked && !exceptionFirst && aiPayload?.nextQuestionTextEn
          ? aiPayload.nextQuestionTextEn
          : chosen.promptEn,
      promptHi:
        aiPicked && !exceptionFirst && aiPayload?.nextQuestionTextHi
          ? aiPayload.nextQuestionTextHi
          : chosen.promptHi,
    };
    updatedAsked.add(nextQuestion.field);
    assistantMessageEn = nextQuestion.promptEn;
    assistantMessageHi = nextQuestion.promptHi;
  } else {
    assistantMessageEn =
      aiPayload?.explanationEn && savedStatus === 'Eligible'
        ? aiPayload.explanationEn
        : buildFallbackExplanation(evaluation.savedEvaluation, scheme, 'en');
    assistantMessageHi =
      aiPayload?.explanationHi && savedStatus === 'Eligible'
        ? aiPayload.explanationHi
        : buildFallbackExplanation(evaluation.savedEvaluation, scheme, 'hi');
  }

  return {
    extractedFacts,
    updatedAnswers,
    askedFields: [...updatedAsked],
    evaluation,
    done,
    nextQuestion,
    assistantMessage: preferredLanguage === 'hi' ? assistantMessageHi : assistantMessageEn,
    assistantMessageEn,
    assistantMessageHi,
    aiUsed,
    unparsedReply: Boolean(message && Object.keys(extractedFacts).length === 0 && !done),
  };
}
