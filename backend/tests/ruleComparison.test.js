import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compareRulesWithSaved, buildPersonalisedChecklist, evaluateEligibility } from '../src/engine/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const students = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'seeds', 'students.json'), 'utf-8')
);
const nmmss = students.find((s) => s.slug === 'nmmss-scholarship');

describe('Rule Comparison, Failed Fetch & Unreadable Page Scenarios', () => {
  it('Changed rule: shows both saved and live rules, warns user, and links official page without silently picking one', () => {
    const liveExtraction = {
      ok: true,
      acceptedRules: [
        nmmss.rules[0],
        nmmss.rules[1],
        nmmss.rules[2],
        {
          ...nmmss.rules[3],
          value: 500000,
          quote: 'The parental income of the applicant should not exceed ₹5.00 lakh per annum.',
        },
      ],
      rejectedRules: [],
    };

    const comparison = compareRulesWithSaved(nmmss, liveExtraction);

    expect(comparison.mode).toBe('diff_warning');
    expect(comparison.hasChanges).toBe(true);
    expect(comparison.officialUrl).toBe(nmmss.officialUrl);
    expect(comparison.bannerEn).toContain('Warning');
    expect(comparison.liveRulesForComparison).not.toBeNull();

    const changed = comparison.comparisons.find((c) => c.status === 'changed');
    expect(changed).toBeDefined();
    expect(changed.savedRule.value).toBe(350000);
    expect(changed.liveRule.value).toBe(500000);
  });

  it('Failed fetch on unverified record: falls back to saved record and shows "Unverified" instead of a date', () => {
    const comparison = compareRulesWithSaved(nmmss, {
      ok: false,
      reason: 'Request timed out after 10000ms',
    });

    expect(comparison.mode).toBe('fallback');
    expect(comparison.liveCheckOk).toBe(false);
    expect(comparison.bannerEn).toBe(
      'Live check failed. Result based on data verified on Unverified. Confirm on the official page.'
    );
    expect(comparison.rulesForEvaluation).toEqual(nmmss.rules);
  });

  it('Failed fetch on verified record: falls back to saved record and shows exact verified date', () => {
    const verifiedScheme = {
      ...nmmss,
      verified: true,
      lastVerified: '2026-12-01T00:00:00.000Z',
    };

    const comparison = compareRulesWithSaved(verifiedScheme, {
      ok: false,
      reason: 'HTTP 503 Service Unavailable',
    });

    expect(comparison.mode).toBe('fallback');
    expect(comparison.bannerEn).toBe(
      'Live check failed. Result based on data verified on 2026-12-01. Confirm on the official page.'
    );
  });

  it('Page loads with no readable rules (all rules missing or rejected): marks rules as "could_not_check", NOT "rule_changed"', () => {
    const comparison = compareRulesWithSaved(nmmss, {
      ok: true,
      acceptedRules: [],
      rejectedRules: [
        {
          field: 'annualFamilyIncome',
          operator: 'lte',
          value: 100000,
          quote: 'Invented quote not present on page',
          rejectionReason: 'Quote not found on page',
        },
      ],
    });

    expect(comparison.hasChanges).toBe(false);
    expect(comparison.couldNotCheckCount).toBe(nmmss.rules.length);
    expect(comparison.comparisons.every((c) => c.status === 'could_not_check')).toBe(true);
    expect(comparison.comparisons.some((c) => c.status === 'changed')).toBe(false);

    // Evaluation still runs cleanly on saved rules without inventing anything
    const evalRes = evaluateEligibility(comparison.rulesForEvaluation, {
      currentClass: 9,
      schoolType: 'government',
      class7Percentage: 65,
      annualFamilyIncome: 200000,
    });
    expect(evalRes.status).toBe('Eligible');

    const checklist = buildPersonalisedChecklist(nmmss, evalRes, comparison);
    expect(checklist.officialUrl).toBe(nmmss.officialUrl);
  });
});
