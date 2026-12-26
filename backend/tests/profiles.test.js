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
  if (!found) throw new Error(`Scheme ${slug} not found in seeds`);
  return found;
}

describe('Five Fictional Profiles Eligibility Evaluation', () => {
  it('Profile 1 (Ananya - Eligible Student): qualifies for NMMSS', () => {
    const scheme = getScheme('nmmss-scholarship');
    const answers = {
      currentClass: 9,
      schoolType: 'government',
      class7Percentage: 72,
      annualFamilyIncome: 240000,
    };

    const result = evaluateEligibility(scheme.rules, answers);
    expect(result.status).toBe('Eligible');
    expect(result.nextQuestions).toEqual([]);
    expect(result.citedRules.every((r) => r.outcome === 'pass')).toBe(true);

    const checklist = buildPersonalisedChecklist(scheme, result);
    expect(checklist.requiresApproval).toBe(true);
    expect(checklist.neverAutoSubmits).toBe(true);
    expect(checklist.startDate).toBe('June 1, 2026');
    expect(checklist.lastDate).toBe('November 15, 2026');
  });

  it('Profile 2 (Rohan - Ineligible Student): male student is ineligible for AICTE Pragati', () => {
    const scheme = getScheme('aicte-pragati-scholarship');
    const answers = {
      gender: 'male',
      isAicteApprovedTechnicalCourse: true,
      annualFamilyIncome: 400000,
    };

    const result = evaluateEligibility(scheme.rules, answers);
    expect(result.status).toBe('Not eligible');
    expect(result.nextQuestions).toEqual([]);
    expect(result.reasonsEn[0]).toContain('girl student');
    expect(result.citedRules.find((r) => r.field === 'gender')?.outcome).toBe('fail');
  });

  it('Profile 3 (Ramesh - Insufficient Information): missing landHoldingHectares for PM-KMY', () => {
    const scheme = getScheme('pm-kmy');
    const answers = {
      age: 32,
      // landHoldingHectares intentionally omitted
    };

    const result = evaluateEligibility(scheme.rules, answers);
    expect(result.status).toBe('Need more information');
    expect(result.missingFields).toEqual(['landHoldingHectares']);
    expect(result.nextQuestions.map((q) => q.field)).toEqual(['landHoldingHectares']);
  });

  it('Profile 4 (Suresh - Eligible Farmer): qualifies for PM-KISAN', () => {
    const scheme = getScheme('pm-kisan');
    const answers = {
      hasCultivableLand: true,
      isIncomeTaxPayer: false,
      isGovtOrPsuEmployee: false,
    };

    const result = evaluateEligibility(scheme.rules, answers);
    expect(result.status).toBe('Eligible');
    expect(result.nextQuestions).toEqual([]);

    const checklist = buildPersonalisedChecklist(scheme, result);
    expect(checklist.documents.length).toBeGreaterThan(0);
    expect(checklist.portalUrl).toBe('https://pmkisan.gov.in');
  });

  it('Profile 5 (Sunita - Eligible Woman Entrepreneur): qualifies for Stand-Up India', () => {
    const scheme = getScheme('stand-up-india-women');
    const answers = {
      entrepreneurCategory: 'woman',
      age: 29,
      isGreenfieldProject: true,
      isBankDefaulter: false,
    };

    const result = evaluateEligibility(scheme.rules, answers);
    expect(result.status).toBe('Eligible');
    expect(result.nextQuestions).toEqual([]);
    expect(result.citedRules.every((r) => r.outcome === 'pass')).toBe(true);
  });
});
