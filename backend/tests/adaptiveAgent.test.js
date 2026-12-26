import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runAdaptiveTurn } from '../src/services/adaptiveAgent.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const seedsDir = path.resolve(__dirname, '..', 'seeds');

const allSchemes = ['students.json', 'farmers.json', 'women.json'].flatMap((f) =>
  JSON.parse(fs.readFileSync(path.join(seedsDir, f), 'utf-8'))
);

function getScheme(slug) {
  return allSchemes.find((s) => s.slug === slug);
}

describe('Adaptive Questioning Agent (free-text, exceptions, early stop, no repeats)', () => {
  it('extracts multiple facts from free-text via Gemini and skips already-given questions', async () => {
    const scheme = getScheme('nmmss-scholarship');
    const mockClient = {
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
            extractedFacts: {
              currentClass: 9,
              schoolType: 'government',
              annualFamilyIncome: 240000,
            },
            nextQuestionField: 'class7Percentage',
            nextQuestionTextEn: 'What percentage did you score in Class 7?',
            nextQuestionTextHi: 'कक्षा 7 में आपके कितने प्रतिशत अंक थे?',
          }),
        }),
      },
    };

    const res = await runAdaptiveTurn(
      scheme,
      {
        message: 'I am in class 9 at a govt school and family income is 2.4 lakh.',
        answers: {},
        askedFields: [],
        preferredLanguage: 'en',
      },
      { client: mockClient }
    );

    expect(res.aiUsed).toBe(true);
    expect(res.done).toBe(false);
    expect(res.nextQuestion?.field).toBe('class7Percentage');
    expect(res.updatedAnswers.currentClass).toBe(9);
    expect(res.updatedAnswers.annualFamilyIncome).toBe(240000);
  });

  it('handles "I don\'t know" as Cannot Determine without re-asking the same field', async () => {
    const scheme = getScheme('pm-kmy');
    const turn = await runAdaptiveTurn(
      scheme,
      {
        message: "I don't know",
        currentField: 'landHoldingHectares',
        answers: { age: 30 },
        askedFields: ['age', 'landHoldingHectares'],
        preferredLanguage: 'en',
      },
      { apiKey: '' }
    );

    expect(turn.updatedAnswers.landHoldingHectares).toBe("I don't know");
    expect(turn.evaluation.savedEvaluation.status).toBe('Cannot Determine');
    expect(turn.done).toBe(true);
    expect(turn.nextQuestion).toBeNull();
  });

  it('stops early on definitive Not Eligible after checking no exception applies', async () => {
    const scheme = getScheme('aicte-pragati-scholarship');
    const turn = await runAdaptiveTurn(
      scheme,
      {
        message: 'male',
        currentField: 'gender',
        answers: {},
        askedFields: ['gender'],
        preferredLanguage: 'en',
      },
      { apiKey: '' }
    );

    expect(turn.evaluation.savedEvaluation.status).toBe('Not Eligible');
    expect(turn.done).toBe(true);
    expect(turn.nextQuestion).toBeNull();
  });

  it('checks SC/ST exception before stopping early on NMMSS Class 7 marks < 55%', async () => {
    const scheme = getScheme('nmmss-scholarship');
    const turn = await runAdaptiveTurn(
      scheme,
      {
        message: '52',
        currentField: 'class7Percentage',
        answers: { currentClass: 9, schoolType: 'government', annualFamilyIncome: 200000 },
        askedFields: ['currentClass', 'schoolType', 'annualFamilyIncome', 'class7Percentage'],
        preferredLanguage: 'en',
      },
      { apiKey: '' }
    );

    expect(turn.done).toBe(false);
    expect(turn.nextQuestion?.field).toBe('socialCategory');
    expect(turn.evaluation.savedEvaluation.status).toBe('Cannot Determine');
  });
});
