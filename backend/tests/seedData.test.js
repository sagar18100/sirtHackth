import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SchemeSeedListSchema, isForbiddenPiiField } from '../src/validation/schemeSchema.js';
import { getQuestionsForRules } from '../src/engine/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const seedsDir = path.resolve(__dirname, '..', 'seeds');

const SEED_FILES = [
  { file: 'students.json', category: 'Students' },
  { file: 'farmers.json', category: 'Farmers' },
  { file: 'women.json', category: 'Women' },
  { file: 'pwd.json', category: 'PwD' },
];

describe('Seed JSON files & Safety Constraints', () => {
  it.each(SEED_FILES)('$file passes Zod validation, has 4-5 schemes, and starts unverified', ({ file, category }) => {
    const raw = fs.readFileSync(path.join(seedsDir, file), 'utf-8');
    const data = JSON.parse(raw);
    const parsed = SchemeSeedListSchema.parse(data);

    expect(parsed.length).toBeGreaterThanOrEqual(4);
    expect(parsed.length).toBeLessThanOrEqual(5);

    for (const scheme of parsed) {
      expect(scheme.category).toBe(category);
      expect(scheme.verified).toBe(false);
      expect(scheme.lastVerified).toBeNull();
      expect(scheme.officialUrl).toMatch(/^https:\/\//);

      for (const rule of scheme.rules) {
        expect(isForbiddenPiiField(rule.field)).toBe(false);
      }
    }
  });

  it('never asks for Aadhaar, PAN, or bank account numbers and never asks twice', () => {
    const mixedRules = [
      { field: 'aadhaar', operator: 'eq', value: '1234', quote: 'test' },
      { field: 'pan_number', operator: 'eq', value: 'ABCDE', quote: 'test' },
      { field: 'bank_account', operator: 'eq', value: '999', quote: 'test' },
      { field: 'age', operator: 'gte', value: 18, quote: 'test' },
      { field: 'age', operator: 'lte', value: 40, quote: 'test' },
      { field: 'annualFamilyIncome', operator: 'lte', value: 350000, quote: 'test' },
    ];

    const initialQuestions = getQuestionsForRules(mixedRules, {});
    expect(initialQuestions.map((q) => q.field)).toEqual(['age', 'annualFamilyIncome']);

    const afterAgeAnswered = getQuestionsForRules(mixedRules, { age: 25 });
    expect(afterAgeAnswered.map((q) => q.field)).toEqual(['annualFamilyIncome']);
  });
});
