import { GoogleGenAI } from '@google/genai';
import { isForbiddenPiiField } from '../validation/schemeSchema.js';
import {
  evaluateEligibility,
  buildPersonalisedChecklist,
  matchSchemesForUser,
  findAlternativeSchemes,
} from '../engine/index.js';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const MAX_AGENT_STEPS = 6;

function sanitizeFacts(facts = {}) {
  const clean = {};
  for (const [k, v] of Object.entries(facts || {})) {
    if (!isForbiddenPiiField(k) && v !== undefined && v !== null && v !== '') {
      clean[k] = v;
    }
  }
  return clean;
}

/**
 * Gemini function-calling declarations for the bounded read-only Agent Orchestrator.
 * None of these tools can submit applications or collect Aadhaar/PAN/bank numbers.
 */
export const AGENT_TOOL_DECLARATIONS = [
  {
    name: 'search_matching_schemes',
    description:
      'Search and rank government schemes across Students, Farmers, Women, and PwD based on the user query and any extracted facts.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'User situation description or keywords' },
        category: { type: 'STRING', description: 'Optional category: Students, Farmers, Women, or PwD' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_scheme_corpus',
    description:
      'Retrieve verified structured rules, official exceptions, documents, deadlines, and official source URL for a specific scheme slug.',
    parameters: {
      type: 'OBJECT',
      properties: {
        slug: { type: 'STRING', description: 'Scheme slug' },
      },
      required: ['slug'],
    },
  },
  {
    name: 'evaluate_eligibility_rules',
    description:
      'Deterministically evaluate a scheme\'s eligibility rules and official exceptions in plain JavaScript. Always call this before stating Eligible, Not Eligible, or Cannot Determine.',
    parameters: {
      type: 'OBJECT',
      properties: {
        slug: { type: 'STRING', description: 'Scheme slug to evaluate' },
      },
      required: ['slug'],
    },
  },
  {
    name: 'suggest_alternative_schemes',
    description:
      'When a user is Not Eligible for a scheme, find alternative schemes they may qualify for using already-captured facts.',
    parameters: {
      type: 'OBJECT',
      properties: {
        failedSlug: { type: 'STRING', description: 'Scheme slug where the user was Not Eligible' },
      },
      required: ['failedSlug'],
    },
  },
  {
    name: 'build_personalized_checklist',
    description:
      'Generate a personalized document checklist, deadlines, next steps, and official application link requiring human approval.',
    parameters: {
      type: 'OBJECT',
      properties: {
        slug: { type: 'STRING', description: 'Scheme slug' },
      },
      required: ['slug'],
    },
  },
];

function executeTool(name, args, ctx) {
  const start = Date.now();
  const findScheme = (slug) => ctx.allSchemes.find((s) => s.slug === slug) || null;

  let output;
  let summary;
  let status = 'ok';

  switch (name) {
    case 'search_matching_schemes': {
      const q = String(args?.query || ctx.query || '');
      const cat = ['Students', 'Farmers', 'Women', 'PwD'].includes(args?.category)
        ? args.category
        : undefined;
      const res = matchSchemesForUser(ctx.allSchemes, q, ctx.answers, {
        category: cat,
        limit: 5,
      });
      ctx.matches = res.matches;
      ctx.answers = sanitizeFacts({ ...res.capturedHints, ...ctx.answers });
      output = {
        capturedHints: ctx.answers,
        matches: res.matches.map((m) => ({
          slug: m.slug,
          name: m.name,
          category: m.category,
          status: m.status,
          passedRules: m.passedRules,
          totalRules: m.totalRules,
        })),
      };
      summary = `Matched ${res.matches.length} scheme(s)${cat ? ` in ${cat}` : ''}.`;
      break;
    }

    case 'get_scheme_corpus': {
      const scheme = findScheme(args?.slug || ctx.activeSchemeSlug);
      if (!scheme) {
        status = 'error';
        output = { error: 'Scheme not found in corpus.' };
        summary = `Scheme "${args?.slug}" not found.`;
        break;
      }
      output = {
        slug: scheme.slug,
        name: scheme.name,
        category: scheme.category,
        officialUrl: scheme.officialUrl,
        rulesCount: (scheme.rules || []).length,
        exceptionsCount: (scheme.rules || []).reduce(
          (acc, r) => acc + (r.exceptions?.length || 0),
          0
        ),
        startDate: scheme.startDate,
        lastDate: scheme.lastDate,
        corpusReadable: Boolean(scheme.corpusStatus?.readable),
      };
      summary = `Loaded ${output.rulesCount} rules & ${output.exceptionsCount} exception(s) for ${scheme.slug}.`;
      break;
    }

    case 'evaluate_eligibility_rules': {
      const scheme = findScheme(args?.slug || ctx.activeSchemeSlug);
      if (!scheme) {
        status = 'error';
        output = { error: 'Scheme not found.' };
        summary = `Scheme "${args?.slug}" not found.`;
        break;
      }
      const ev = evaluateEligibility(scheme.rules || [], ctx.answers, scheme);
      ctx.evaluations[scheme.slug] = ev;
      ctx.primaryVerdict = ev.status;
      ctx.primarySlug = scheme.slug;
      output = {
        slug: scheme.slug,
        status: ev.status,
        missingFields: ev.missingFields,
        failedRules: ev.failedRules.map((r) => r.condition),
        exceptionsApplied: ev.citedRules
          .filter((r) => r.exceptionApplied)
          .map((r) => r.exceptionApplied.description),
      };
      summary = `JS evaluator verdict for ${scheme.slug}: ${ev.status}${
        ev.missingFields.length ? ` (missing: ${ev.missingFields.join(', ')})` : ''
      }.`;
      break;
    }

    case 'suggest_alternative_schemes': {
      const failedScheme = findScheme(args?.failedSlug || ctx.primarySlug || ctx.activeSchemeSlug);
      const alts = findAlternativeSchemes(ctx.allSchemes, failedScheme, ctx.answers, 3);
      ctx.alternatives = alts;
      output = {
        alternatives: alts.map((a) => ({
          slug: a.slug,
          name: a.name,
          category: a.category,
          status: a.status,
        })),
      };
      summary = `Found ${alts.length} alternative scheme(s) using captured facts.`;
      break;
    }

    case 'build_personalized_checklist': {
      const scheme = findScheme(args?.slug || ctx.primarySlug || ctx.activeSchemeSlug);
      if (!scheme) {
        status = 'error';
        output = { error: 'Scheme not found.' };
        summary = `Scheme "${args?.slug}" not found.`;
        break;
      }
      const ev =
        ctx.evaluations[scheme.slug] ||
        evaluateEligibility(scheme.rules || [], ctx.answers, scheme);
      const checklist = buildPersonalisedChecklist(scheme, ev, null, ctx.answers);
      ctx.checklist = checklist;
      output = {
        slug: scheme.slug,
        documentsCount: checklist.documents.length,
        requiresApproval: checklist.requiresApproval,
        neverAutoSubmits: checklist.neverAutoSubmits,
      };
      summary = `Built checklist with ${checklist.documents.length} personalized document(s) (human approval required).`;
      break;
    }

    default: {
      status = 'error';
      output = { error: `Unknown tool "${name}".` };
      summary = `Blocked unknown tool "${name}".`;
    }
  }

  ctx.toolTrace.push({
    step: ctx.toolTrace.length + 1,
    tool: name,
    args: args || {},
    summary,
    status,
    durationMs: Date.now() - start,
  });

  return output;
}

function buildFinalSummaryMessage(ctx, preferredLanguage) {
  const isHi = preferredLanguage === 'hi';
  if (ctx.primarySlug && ctx.primaryVerdict) {
    const scheme = ctx.allSchemes.find((s) => s.slug === ctx.primarySlug);
    const name = scheme ? (isHi ? scheme.nameHi : scheme.name) : ctx.primarySlug;
    if (ctx.primaryVerdict === 'Not Eligible' && ctx.alternatives.length > 0) {
      const altNames = ctx.alternatives.map((a) => (isHi ? a.nameHi : a.name)).join(', ');
      return isHi
        ? `${name} के लिए आप पात्र नहीं हैं। आपकी पहले से दी गई जानकारी के आधार पर विकल्प योजनाएं: ${altNames}।`
        : `You are Not Eligible for ${name}. Based on your already-captured facts, consider checking these alternatives: ${altNames}.`;
    }
    if (ctx.primaryVerdict === 'Eligible') {
      return isHi
        ? `आप ${name} के लिए पात्र (Eligible) हैं। व्यक्तिगत चेकलिस्ट तैयार है—कृपया समीक्षा कर स्वीकृति दें।`
        : `You are Eligible for ${name}. Your personalized checklist is ready for human review and approval.`;
    }
    return isHi
      ? `${name} के लिए अभी निर्णय संभव नहीं (Cannot Determine)। छूटी जानकारी जांचें।`
      : `Verdict for ${name} is Cannot Determine. Please provide the missing details to verify eligibility.`;
  }

  if (ctx.matches.length > 0) {
    const top = ctx.matches[0];
    return isHi
      ? `आपकी स्थिति के आधार पर ${ctx.matches.length} उपयुक्त योजनाएं मिलीं। शीर्ष मिलान: ${top.nameHi} (${top.status})।`
      : `Found ${ctx.matches.length} matching scheme(s) for your situation. Top match: ${top.name} (${top.status}).`;
  }

  return isHi
    ? 'इस प्रश्न से कोई सीधी योजना नहीं मिली। कृपया श्रेणी (छात्र, किसान, महिलाएं) चुनें या अधिक विवरण लिखें।'
    : 'No direct scheme match found. Try mentioning whether you are a student, farmer, or woman entrepreneur, or browse a category below.';
}

/**
 * Runs a bounded Gemini function-calling Agent Orchestrator loop with safe read-only tools.
 * Gracefully executes the exact same tool chain deterministically if Gemini is unavailable.
 */
export async function runAgentOrchestrator(allSchemes = [], payload = {}, options = {}) {
  const query = String(payload.query || '').trim();
  const preferredLanguage = payload.preferredLanguage === 'hi' ? 'hi' : 'en';
  const activeSchemeSlug = payload.activeSchemeSlug || null;
  const ctx = {
    allSchemes,
    query,
    activeSchemeSlug,
    answers: sanitizeFacts(payload.answers),
    matches: [],
    alternatives: [],
    evaluations: {},
    checklist: null,
    primarySlug: activeSchemeSlug,
    primaryVerdict: null,
    toolTrace: [],
  };

  let aiUsed = false;
  let finalMessage = '';

  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
  const model = options.model ?? (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);

  if (options.client || apiKey) {
    try {
      const ai = options.client || new GoogleGenAI({ apiKey });
      const systemPrompt = [
        'You are the bounded Orchestrator AI Agent for an Indian Government Scheme verification portal.',
        'Use the provided read-only tools to discover matching schemes, load verified official corpus data, evaluate eligibility strictly via JS rules, suggest alternatives when Not Eligible, and build a personalized checklist.',
        'NEVER guess eligibility without calling evaluate_eligibility_rules.',
        'NEVER ask for Aadhaar, PAN, or bank numbers. NEVER claim to submit applications.',
        `Reply concisely in ${preferredLanguage === 'hi' ? 'Hindi' : 'English'}.`,
      ].join(' ');

      const contents = [
        {
          role: 'user',
          parts: [
            {
              text: JSON.stringify({
                userGoal: query || 'Evaluate scheme eligibility and recommend options',
                activeSchemeSlug,
                capturedFacts: ctx.answers,
              }),
            },
          ],
        },
      ];

      for (let step = 0; step < MAX_AGENT_STEPS; step += 1) {
        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: systemPrompt,
            temperature: 0,
            tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
          },
        });

        const calls = response?.functionCalls || [];
        if (!Array.isArray(calls) || calls.length === 0) {
          const text = typeof response?.text === 'function' ? response.text() : response?.text;
          if (text) finalMessage = String(text).trim();
          aiUsed = ctx.toolTrace.length > 0;
          break;
        }

        // Preserve raw model content (including Gemini 3.x thoughtSignature on functionCall parts)
        const modelContent = response?.candidates?.[0]?.content;
        if (modelContent && Array.isArray(modelContent.parts) && modelContent.parts.length > 0) {
          contents.push(modelContent);
        } else {
          const modelParts = calls.map((c) => ({ functionCall: { name: c.name, args: c.args || {} } }));
          contents.push({ role: 'model', parts: modelParts });
        }

        const responseParts = [];
        for (const call of calls) {
          const result = executeTool(call.name, call.args || {}, ctx);
          responseParts.push({
            functionResponse: {
              name: call.name,
              response: { result },
            },
          });
        }
        contents.push({ role: 'user', parts: responseParts });
        aiUsed = true;
      }
    } catch {
      aiUsed = ctx.toolTrace.length > 0;
    }
  }

  // Deterministic fallback / completion guarantees a verified verdict even if Gemini stops mid-loop
  if (activeSchemeSlug && !ctx.primaryVerdict) {
    if (!ctx.toolTrace.some((t) => t.tool === 'get_scheme_corpus')) {
      executeTool('get_scheme_corpus', { slug: activeSchemeSlug }, ctx);
    }
    const evalOut = executeTool('evaluate_eligibility_rules', { slug: activeSchemeSlug }, ctx);
    if (evalOut.status === 'Not Eligible' && ctx.alternatives.length === 0) {
      executeTool('suggest_alternative_schemes', { failedSlug: activeSchemeSlug }, ctx);
    } else if (!ctx.checklist) {
      executeTool('build_personalized_checklist', { slug: activeSchemeSlug }, ctx);
    }
  } else if (ctx.toolTrace.length === 0) {
    executeTool('search_matching_schemes', { query }, ctx);
    if (ctx.matches[0]?.slug) {
      const topSlug = ctx.matches[0].slug;
      executeTool('get_scheme_corpus', { slug: topSlug }, ctx);
      const evalOut = executeTool('evaluate_eligibility_rules', { slug: topSlug }, ctx);
      if (evalOut.status === 'Not Eligible') {
        executeTool('suggest_alternative_schemes', { failedSlug: topSlug }, ctx);
      } else if (evalOut.status === 'Eligible') {
        executeTool('build_personalized_checklist', { slug: topSlug }, ctx);
      }
    }
  }

  // Never let an LLM message contradict the deterministic JS verdict
  const authoritativeMessage = buildFinalSummaryMessage(ctx, preferredLanguage);

  return {
    aiUsed,
    mode: aiUsed ? 'gemini_tool_calling' : 'deterministic_tool_chain',
    message:
      ctx.primaryVerdict && finalMessage && !finalMessage.toLowerCase().includes(ctx.primaryVerdict.toLowerCase())
        ? authoritativeMessage
        : finalMessage || authoritativeMessage,
    capturedFacts: ctx.answers,
    primarySlug: ctx.primarySlug,
    primaryVerdict: ctx.primaryVerdict,
    matches: ctx.matches,
    alternatives: ctx.alternatives,
    checklist: ctx.checklist,
    toolTrace: ctx.toolTrace,
  };
}
