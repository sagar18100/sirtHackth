import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runAgentOrchestrator } from '../src/services/agentOrchestrator.js';
import { matchSchemesForUser, findAlternativeSchemes } from '../src/engine/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const seedsDir = path.resolve(__dirname, '..', 'seeds');

const allSchemes = ['students.json', 'farmers.json', 'women.json'].flatMap((f) =>
  JSON.parse(fs.readFileSync(path.join(seedsDir, f), 'utf-8'))
);

describe('Tool-Calling AI Agent Orchestrator & Scheme Matcher', () => {
  it('executes bounded Gemini function calls and records toolTrace', async () => {
    let callStep = 0;
    const mockClient = {
      models: {
        generateContent: async () => {
          callStep += 1;
          if (callStep === 1) {
            return {
              functionCalls: [
                { name: 'get_scheme_corpus', args: { slug: 'pm-kisan' } },
                { name: 'evaluate_eligibility_rules', args: { slug: 'pm-kisan' } },
              ],
            };
          }
          if (callStep === 2) {
            return {
              functionCalls: [
                { name: 'build_personalized_checklist', args: { slug: 'pm-kisan' } },
              ],
            };
          }
          return {
            functionCalls: [],
            text: 'You are Eligible for PM-KISAN. Please review and approve your checklist.',
          };
        },
      },
    };

    const res = await runAgentOrchestrator(
      allSchemes,
      {
        query: 'Check PM-KISAN eligibility',
        activeSchemeSlug: 'pm-kisan',
        answers: {
          hasCultivableLand: true,
          isIncomeTaxPayer: false,
          isGovtOrPsuEmployee: false,
          aadhaar: '1234-5678-9012', // must be stripped!
        },
      },
      { client: mockClient }
    );

    expect(res.aiUsed).toBe(true);
    expect(res.mode).toBe('gemini_tool_calling');
    expect(res.primaryVerdict).toBe('Eligible');
    expect(res.capturedFacts.aadhaar).toBeUndefined();
    expect(res.toolTrace.map((t) => t.tool)).toEqual([
      'get_scheme_corpus',
      'evaluate_eligibility_rules',
      'build_personalized_checklist',
    ]);
    expect(res.checklist?.requiresApproval).toBe(true);
  });

  it('runs deterministic tool chain fallback and suggests alternatives when Not Eligible', async () => {
    const res = await runAgentOrchestrator(
      allSchemes,
      {
        query: 'Check AICTE Pragati',
        activeSchemeSlug: 'aicte-pragati-scholarship',
        answers: {
          gender: 'male',
          isAicteApprovedTechnicalCourse: true,
          annualFamilyIncome: 400000,
        },
      },
      { apiKey: '' }
    );

    expect(res.aiUsed).toBe(false);
    expect(res.mode).toBe('deterministic_tool_chain');
    expect(res.primaryVerdict).toBe('Not Eligible');
    expect(res.alternatives.length).toBeGreaterThan(0);
    expect(res.alternatives.some((a) => a.slug === 'aicte-pragati-scholarship')).toBe(false);
    expect(res.toolTrace.map((t) => t.tool)).toContain('suggest_alternative_schemes');
  });

  it('discovers matching schemes across categories from natural language query', () => {
    const res = matchSchemesForUser(
      allSchemes,
      'I am a class 9 SC student at a govt school with 2 lakh annual income'
    );
    expect(res.matches.length).toBeGreaterThan(0);
    expect(res.matches[0].slug).toBe('nmmss-scholarship');
    expect(res.capturedHints.currentClass).toBe(9);
    expect(res.capturedHints.socialCategory).toBe('sc');
    expect(res.capturedHints.annualFamilyIncome).toBe(200000);
  });

  it('never suggests the failed scheme itself as an alternative', () => {
    const failed = allSchemes.find((s) => s.slug === 'aicte-pragati-scholarship');
    const alts = findAlternativeSchemes(allSchemes, failed, { gender: 'male' }, 3);
    expect(alts.every((a) => a.slug !== 'aicte-pragati-scholarship')).toBe(true);
  });
});
