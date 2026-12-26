import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAdaptiveTurn } from '../src/services/adaptiveAgent.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const seedsDir = path.join(backendRoot, 'seeds');
const evalDir = path.join(backendRoot, 'eval');

const allSchemes = ['students.json', 'farmers.json', 'women.json'].flatMap((f) =>
  JSON.parse(fs.readFileSync(path.join(seedsDir, f), 'utf-8'))
);

async function main() {
  const profiles = JSON.parse(fs.readFileSync(path.join(evalDir, 'profiles.json'), 'utf-8'));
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

    // Seed initial question deterministically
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

    // Walk through scripted replies adaptively (stops early when agent sets done=true!)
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
  console.log(`Evaluation complete: ${passedCount}/${results.length} passed.`);
  for (const r of results) {
    console.log(
      `  [${r.pass ? 'PASS' : 'FAIL'}] ${r.name} (${r.schemeSlug}): expected=${r.expectedResult}, actual=${r.actualResult}, questions=${r.questionsAsked.length}, citations=${r.citationsShown.length}`
    );
  }
}

main().catch((err) => {
  console.error('Evaluation failed:', err.message);
  process.exit(1);
});
