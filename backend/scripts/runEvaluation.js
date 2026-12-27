import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { runAdaptiveTurn } from '../src/services/adaptiveAgent.js';
import { runAgentOrchestrator } from '../src/services/agentOrchestrator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const seedsDir = path.join(backendRoot, 'seeds');
const evalDir = path.join(backendRoot, 'eval');

dotenv.config({ path: path.join(backendRoot, '.env') });

const isLiveMode = process.argv.includes('--live');

const allSchemes = ['students.json', 'farmers.json', 'women.json', 'pwd.json'].flatMap((f) =>
  JSON.parse(fs.readFileSync(path.join(seedsDir, f), 'utf-8'))
);

function parseScriptedFacts(profile) {
  const facts = {};
  for (const t of profile.turns || []) {
    if (t.input === 'Yes') facts[t.field] = true;
    else if (t.input === 'No') facts[t.field] = false;
    else if (!Number.isNaN(Number(t.input)) && t.input.trim() !== '') facts[t.field] = Number(t.input);
    else facts[t.field] = t.input;
  }
  return facts;
}

async function runDeterministicEvaluation(profiles) {
  const results = [];

  for (const profile of profiles) {
    const scheme = allSchemes.find((s) => s.slug === profile.schemeSlug);
    if (!scheme) {
      results.push({
        ...profile,
        actualResult: 'Error',
        pass: false,
        error: `Scheme "${profile.schemeSlug}" not found.`,
      });
      continue;
    }

    let answers = {};
    let askedFields = [];
    const questionsAsked = [];
    let lastTurn = null;

    const init = await runAdaptiveTurn(
      scheme,
      { message: '', answers, askedFields, preferredLanguage: 'en' },
      { apiKey: '' }
    );
    askedFields = init.askedFields;
    let currentQ = init.nextQuestion;
    if (currentQ) {
      questionsAsked.push({ field: currentQ.field, prompt: currentQ.promptEn });
    }

    for (const scripted of profile.turns) {
      if (!currentQ || lastTurn?.done) break;
      const matchingTurn =
        profile.turns.find((t) => t.field === currentQ.field) || scripted;
      const turn = await runAdaptiveTurn(
        scheme,
        {
          message: matchingTurn.input,
          currentField: currentQ.field,
          answers,
          askedFields,
          preferredLanguage: 'en',
        },
        { apiKey: '' }
      );
      lastTurn = turn;
      answers = turn.updatedAnswers;
      askedFields = turn.askedFields;
      currentQ = turn.nextQuestion;
      if (currentQ) {
        questionsAsked.push({ field: currentQ.field, prompt: currentQ.promptEn });
      }
    }

    const savedEval = lastTurn?.evaluation?.savedEvaluation || init.evaluation.savedEvaluation;
    const actualResult = savedEval.status;
    const citationsShown = (savedEval.citedRules || [])
      .filter((r) => r.outcome !== 'missing' || actualResult === 'Cannot Determine')
      .map((r) => ({
        field: r.field,
        outcome: r.outcome,
        sourceUrl: r.sourceUrl,
        supportingText: r.supportingText || r.quote,
        lastCheckedDate: r.lastCheckedDate || null,
        exceptionApplied: r.exceptionApplied?.description || null,
      }));

    const pass = actualResult === profile.expectedResult;
    results.push({
      id: profile.id,
      name: profile.name,
      category: profile.category,
      schemeSlug: scheme.slug,
      schemeName: scheme.name,
      officialUrl: scheme.officialUrl,
      scenario: profile.scenario,
      expectedResult: profile.expectedResult,
      actualResult,
      expectedNote: profile.expectedNote,
      verifiedAgainstOfficial: Boolean(profile.verifiedAgainstOfficial),
      pass,
      stoppedEarly: Boolean(lastTurn?.done && questionsAsked.length < scheme.rules.length),
      questionsAsked,
      collectedAnswers: answers,
      failedRules: (savedEval.failedRules || []).map((r) => r.condition || r.labelEn || r.field),
      missingInfo: savedEval.missingFields || [],
      citationsShown,
    });
  }

  const passedCount = results.filter((r) => r.pass).length;
  const report = {
    generatedAt: new Date().toISOString(),
    mode: 'deterministic_adaptive_eval',
    totalProfiles: results.length,
    passedCount,
    failedCount: results.length - passedCount,
    profiles: results,
  };

  fs.writeFileSync(path.join(evalDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  console.log(`Deterministic evaluation complete: ${passedCount}/${results.length} passed.`);
  for (const r of results) {
    console.log(
      `  [${r.pass ? 'PASS' : 'FAIL'}] ${r.name} (${r.schemeSlug}): expected=${r.expectedResult}, actual=${r.actualResult}, questions=${r.questionsAsked.length}, citations=${r.citationsShown.length}`
    );
  }
}

async function runLiveGeminiEvaluation(profiles) {
  const results = [];
  for (const profile of profiles) {
    const start = Date.now();
    const answers = parseScriptedFacts(profile);
    const res = await runAgentOrchestrator(allSchemes, {
      query: `${profile.scenario} Evaluate ${profile.schemeSlug}.`,
      activeSchemeSlug: profile.schemeSlug,
      answers,
      preferredLanguage: 'en',
    });
    const latencyMs = Date.now() - start;
    const actualResult = res.primaryVerdict || 'Unknown';
    const pass = actualResult === profile.expectedResult;

    results.push({
      id: profile.id,
      name: profile.name,
      category: profile.category,
      schemeSlug: profile.schemeSlug,
      expectedResult: profile.expectedResult,
      actualResult,
      pass,
      aiUsed: Boolean(res.aiUsed),
      mode: res.mode,
      latencyMs,
      toolCalls: (res.toolTrace || []).map((t) => ({
        tool: t.tool,
        status: t.status,
        durationMs: t.durationMs,
        summary: t.summary,
      })),
      alternativesSuggested: (res.alternatives || []).map((a) => a.slug),
    });
  }

  const passedCount = results.filter((r) => r.pass).length;
  const aiCount = results.filter((r) => r.aiUsed).length;
  const liveReport = {
    generatedAt: new Date().toISOString(),
    mode: aiCount > 0 ? 'live_gemini_tool_calling' : 'deterministic_tool_chain_fallback',
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    totalProfiles: results.length,
    passedCount,
    failedCount: results.length - passedCount,
    aiPoweredCount: aiCount,
    avgLatencyMs: Math.round(
      results.reduce((acc, r) => acc + r.latencyMs, 0) / Math.max(1, results.length)
    ),
    profiles: results,
  };

  fs.writeFileSync(
    path.join(evalDir, 'live-report.json'),
    `${JSON.stringify(liveReport, null, 2)}\n`,
    'utf-8'
  );
  console.log(
    `Live Gemini evaluation complete: ${passedCount}/${results.length} passed (${aiCount}/${results.length} used live Gemini, avg ${liveReport.avgLatencyMs}ms).`
  );
  for (const r of results) {
    console.log(
      `  [${r.pass ? 'PASS' : 'FAIL'}] ${r.name} | mode=${r.mode} | latency=${r.latencyMs}ms | tools=${r.toolCalls.length}`
    );
  }
}

async function main() {
  const profiles = JSON.parse(fs.readFileSync(path.join(evalDir, 'profiles.json'), 'utf-8'));
  if (isLiveMode) {
    await runLiveGeminiEvaluation(profiles);
  } else {
    await runDeterministicEvaluation(profiles);
  }
}

main().catch((err) => {
  console.error('Evaluation failed:', err.message);
  process.exit(1);
});
