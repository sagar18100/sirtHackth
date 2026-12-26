import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { evaluateEligibility, buildPersonalisedChecklist } from '../src/engine/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const seedsDir = path.resolve(__dirname, '..', 'seeds');

const allSchemes = ['students.json', 'farmers.json', 'women.json'].flatMap((f) =>
  JSON.parse(fs.readFileSync(path.join(seedsDir, f), 'utf-8'))
);

function getScheme(slug) {
  const found = allSchemes.find((s) => s.slug === slug);
  if (!found) throw new Error(`Scheme ${slug} not found`);
  return found;
}

describe('Exceptions, "I don\'t know", Early Stop & Citations', () => {
  it('checks SC/ST 5% relaxation exception before failing NMMSS Class 7 marks rule', () => {
    const scheme = getScheme('nmmss-scholarship');
    // Step 1: student scored 52% (< 55% general cutoff), socialCategory not answered yet
    const pending = evaluateEligibility(
      scheme.rules,
      { currentClass: 9, schoolType: 'government', class7Percentage: 52, annualFamilyIncome: 200000 },
      scheme
    );
    expect(pending.status).toBe('Cannot Determine');
    expect(pending.pendingExceptionFields).toContain('socialCategory');
    expect(pending.nextQuestions.map((q) => q.field)).toContain('socialCategory');

    // Step 2: SC student passes via official relaxation (50% threshold)
    const eligible = evaluateEligibility(
      scheme.rules,
      {
        currentClass: 9,
        schoolType: 'government',
        class7Percentage: 52,
        annualFamilyIncome: 200000,
        socialCategory: 'sc',
      },
      scheme
    );
    expect(eligible.status).toBe('Eligible');
    const marksRule = eligible.citedRules.find((r) => r.field === 'class7Percentage');
    expect(marksRule?.exceptionApplied?.overrideValue).toBe(50);
    expect(marksRule?.sourceUrl).toMatch(/^https:\/\//);
    expect(marksRule?.supportingText).toContain('relaxation for SC/ST');

    // Step 3: General student with 52% is definitively Not Eligible (early stop!)
    const ineligible = evaluateEligibility(
      scheme.rules,
      {
        currentClass: 9,
        schoolType: 'government',
        class7Percentage: 52,
        annualFamilyIncome: 200000,
        socialCategory: 'general',
      },
      scheme
    );
    expect(ineligible.status).toBe('Not Eligible');
    expect(ineligible.nextQuestions).toEqual([]);
    expect(ineligible.failedRules[0].field).toBe('class7Percentage');
  });

  it('checks twins/triplets exception for Sukanya Samriddhi Yojana', () => {
    const scheme = getScheme('sukanya-samriddhi-yojana');
    const result = evaluateEligibility(
      scheme.rules,
      {
        girlChildAge: 4,
        isGirlChildResidentIndian: true,
        existingFamilySsyAccounts: 2,
        hasTwinsOrTriplets: true,
      },
      scheme
    );
    expect(result.status).toBe('Eligible');
    expect(
      result.citedRules.find((r) => r.field === 'existingFamilySsyAccounts')?.exceptionApplied
        ?.waivesRule
    ).toBe(true);
  });

  it('treats "I don\'t know" as Cannot Determine (never yes/no) and does not re-ask', () => {
    const scheme = getScheme('pm-kmy');
    const result = evaluateEligibility(
      scheme.rules,
      { age: 30, landHoldingHectares: "I don't know" },
      scheme
    );
    expect(result.status).toBe('Cannot Determine');
    expect(result.unknownFields).toEqual(['landHoldingHectares']);
    expect(result.missingFields).toEqual(['landHoldingHectares']);
    expect(result.nextQuestions).toEqual([]);
  });

  it('includes sourceUrl, supportingText, and personalised documents in checklist', () => {
    const scheme = getScheme('stand-up-india-women');
    const evalWoman = evaluateEligibility(
      scheme.rules,
      {
        entrepreneurCategory: 'woman',
        age: 29,
        isGreenfieldProject: true,
        isBankDefaulter: false,
      },
      scheme
    );
    const checklist = buildPersonalisedChecklist(scheme, evalWoman, null, {
      entrepreneurCategory: 'woman',
      age: 29,
      isGreenfieldProject: true,
      isBankDefaulter: false,
    });
    // Caste certificate should be excluded for non-SC/ST woman entrepreneur
    expect(checklist.documents.some((d) => d.toLowerCase().includes('caste'))).toBe(false);
    expect(checklist.nextStepsEn.length).toBeGreaterThan(0);
    expect(checklist.requiresApproval).toBe(true);
    expect(checklist.neverAutoSubmits).toBe(true);
  });
});
