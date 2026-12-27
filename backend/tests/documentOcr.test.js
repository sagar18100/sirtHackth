import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { verifyDocumentWithOcr } from '../src/services/documentOcr.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const students = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'seeds', 'students.json'), 'utf-8')
);
const nmmss = students.find((s) => s.slug === 'nmmss-scholarship');
const sampleBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function mockClient(payload) {
  return {
    models: {
      generateContent: async () => ({ text: JSON.stringify(payload) }),
    },
  };
}

describe('Optional Privacy-First Document OCR Pre-Check', () => {
  it('verifies a clear Income Certificate and passes scheme income rule', async () => {
    const res = await verifyDocumentWithOcr(
      {
        schemeSlug: nmmss.slug,
        expectedDocument: 'Income Certificate',
        mimeType: 'image/png',
        fileBase64: sampleBase64,
      },
      nmmss,
      {
        client: mockClient({
          containsSensitiveId: false,
          detectedDocumentType: 'Income Certificate',
          matchesExpected: true,
          readability: 'clear',
          extractedSafeFacts: {
            annualFamilyIncome: 240000,
            issueDate: '2026-08-10',
            issuerAuthority: 'Tehsildar',
            aadhaarNumber: '123456789012', // must be stripped!
          },
          warningsEn: [],
          warningsHi: [],
        }),
      }
    );

    expect(res.status).toBe('Ready');
    expect(res.storedOnServer).toBe(false);
    expect(res.extractedSafeFacts.annualFamilyIncome).toBe(240000);
    expect(res.extractedSafeFacts.aadhaarNumber).toBeUndefined();
    expect(res.ruleChecks[0].outcome).toBe('pass');
  });

  it('flags Needs Attention when income exceeds scheme cap', async () => {
    const res = await verifyDocumentWithOcr(
      {
        schemeSlug: nmmss.slug,
        expectedDocument: 'Income Certificate',
        mimeType: 'image/png',
        fileBase64: sampleBase64,
      },
      nmmss,
      {
        client: mockClient({
          containsSensitiveId: false,
          detectedDocumentType: 'Income Certificate',
          matchesExpected: true,
          readability: 'clear',
          extractedSafeFacts: { annualFamilyIncome: 500000 },
          warningsEn: [],
          warningsHi: [],
        }),
      }
    );

    expect(res.status).toBe('Needs Attention');
    expect(res.ruleChecks[0].outcome).toBe('fail');
  });

  it('blocks sensitive Aadhaar/PAN documents before calling AI', async () => {
    let called = false;
    const res = await verifyDocumentWithOcr(
      {
        schemeSlug: nmmss.slug,
        expectedDocument: 'Aadhaar Card',
        mimeType: 'image/png',
        fileBase64: sampleBase64,
      },
      nmmss,
      {
        client: {
          models: {
            generateContent: async () => {
              called = true;
              return { text: '{}' };
            },
          },
        },
      }
    );

    expect(called).toBe(false);
    expect(res.sensitiveBlocked).toBe(true);
    expect(res.status).toBe('Blocked (Sensitive ID)');
    expect(res.extractedSafeFacts).toEqual({});
  });

  it('flags Wrong Document and Unreadable (blurry) results accurately', async () => {
    const wrong = await verifyDocumentWithOcr(
      {
        schemeSlug: nmmss.slug,
        expectedDocument: 'Income Certificate',
        mimeType: 'image/png',
        fileBase64: sampleBase64,
      },
      nmmss,
      {
        client: mockClient({
          containsSensitiveId: false,
          detectedDocumentType: 'Class VII Marksheet',
          matchesExpected: false,
          readability: 'clear',
          extractedSafeFacts: {},
          warningsEn: ['Document does not match expected type.'],
          warningsHi: ['दस्तावेज़ अपेक्षित प्रकार से मेल नहीं खाता।'],
        }),
      }
    );
    expect(wrong.status).toBe('Wrong Document');

    const blurry = await verifyDocumentWithOcr(
      {
        schemeSlug: nmmss.slug,
        expectedDocument: 'Income Certificate',
        mimeType: 'image/png',
        fileBase64: sampleBase64,
      },
      nmmss,
      {
        client: mockClient({
          containsSensitiveId: false,
          detectedDocumentType: 'Income Certificate',
          matchesExpected: true,
          readability: 'blurry',
          extractedSafeFacts: {},
          warningsEn: ['Image is blurry.'],
          warningsHi: ['छवि धुंधली है।'],
        }),
      }
    );
    expect(blurry.status).toBe('Unreadable');
  });

  it('provides real-time fieldMatching feedback comparing document vs user profile answers', async () => {
    const mismatch = await verifyDocumentWithOcr(
      {
        schemeSlug: nmmss.slug,
        expectedDocument: 'Income Certificate',
        mimeType: 'image/png',
        fileBase64: sampleBase64,
        userAnswers: { annualFamilyIncome: 180000 },
      },
      nmmss,
      {
        client: mockClient({
          containsSensitiveId: false,
          detectedDocumentType: 'Income Certificate',
          matchesExpected: true,
          readability: 'clear',
          extractedSafeFacts: { annualFamilyIncome: 240000 },
          warningsEn: [],
          warningsHi: [],
        }),
      }
    );

    expect(mismatch.status).toBe('Needs Attention');
    const incomeMatch = mismatch.fieldMatching.find((m) => m.field === 'annualFamilyIncome');
    expect(incomeMatch?.matchStatus).toBe('mismatch');
    expect(incomeMatch?.documentValue).toBe(240000);
    expect(incomeMatch?.profileValue).toBe(180000);

    const exact = await verifyDocumentWithOcr(
      {
        schemeSlug: nmmss.slug,
        expectedDocument: 'Income Certificate',
        mimeType: 'image/png',
        fileBase64: sampleBase64,
        userAnswers: { annualFamilyIncome: 240000 },
      },
      nmmss,
      {
        client: mockClient({
          containsSensitiveId: false,
          detectedDocumentType: 'Income Certificate',
          matchesExpected: true,
          readability: 'clear',
          extractedSafeFacts: { annualFamilyIncome: 240000 },
          warningsEn: [],
          warningsHi: [],
        }),
      }
    );
    expect(exact.status).toBe('Ready');
    expect(exact.fieldMatching.find((m) => m.field === 'annualFamilyIncome')?.matchStatus).toBe('matched');
  });
});
