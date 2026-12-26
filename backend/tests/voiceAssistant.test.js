import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  handleVoiceAssistantQuery,
  handleVoiceAudioQuery,
} from '../src/services/voiceAssistant.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const students = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'seeds', 'students.json'), 'utf-8')
);

function makeMockClient(responseObj) {
  return {
    models: {
      generateContent: async () => ({
        text: JSON.stringify(responseObj),
      }),
    },
  };
}

describe('Your Siri Voice Assistant Service', () => {
  it('answers English voice query using grounded catalog and attaches officialUrl', async () => {
    const res = await handleVoiceAssistantQuery(
      { transcript: 'Tell me about NMMSS scholarship benefits', preferredLanguage: 'en' },
      students,
      {
        client: makeMockClient({
          replyText:
            'The National Means-cum-Merit Scholarship Scheme provides 12,000 rupees per year via direct bank transfer for eligible Class 9 students.',
          replyLang: 'en',
          matchedSchemeSlug: 'nmmss-scholarship',
          machineTranslated: false,
        }),
      }
    );

    expect(res.ok).toBe(true);
    expect(res.replyLang).toBe('en');
    expect(res.matchedSchemeSlug).toBe('nmmss-scholarship');
    expect(res.officialUrl).toBe('https://www.pib.gov.in/PressReleasePage.aspx?PRID=2330936');
    expect(res.machineTranslated).toBe(false);
  });

  it('answers Hindi voice query and preserves machineTranslated label', async () => {
    const res = await handleVoiceAssistantQuery(
      { transcript: 'प्रगति छात्रवृत्ति के बारे में बताएं', preferredLanguage: 'hi' },
      students,
      {
        client: makeMockClient({
          replyText:
            'एआईसीटीई प्रगति छात्रवृत्ति योजना के तहत तकनीकी डिग्री या डिप्लोमा करने वाली छात्राओं को प्रति वर्ष 50,000 रुपये की सहायता मिलती है।',
          replyLang: 'hi',
          matchedSchemeSlug: 'aicte-pragati-scholarship',
          machineTranslated: true,
        }),
      }
    );

    expect(res.ok).toBe(true);
    expect(res.replyLang).toBe('hi');
    expect(res.matchedSchemeSlug).toBe('aicte-pragati-scholarship');
    expect(res.machineTranslated).toBe(true);
  });

  it('strips hallucinated scheme slugs so AI can never invent a scheme or link', async () => {
    const res = await handleVoiceAssistantQuery(
      { transcript: 'Tell me about fake scheme', preferredLanguage: 'en' },
      students,
      {
        client: makeMockClient({
          replyText: 'I could not find that scheme in the verified catalog.',
          replyLang: 'en',
          matchedSchemeSlug: 'invented-fake-scheme',
          machineTranslated: false,
        }),
      }
    );

    expect(res.matchedSchemeSlug).toBeNull();
    expect(res.officialUrl).toBeNull();
  });

  it('blocks sensitive PII mentions (Aadhaar, PAN, bank account) without calling AI', async () => {
    let called = false;
    const client = {
      models: {
        generateContent: async () => {
          called = true;
          return { text: '{}' };
        },
      },
    };

    const res = await handleVoiceAssistantQuery(
      { transcript: 'Here is my Aadhaar number 1234 5678', preferredLanguage: 'en' },
      students,
      { client }
    );

    expect(called).toBe(false);
    expect(res.piiBlocked).toBe(true);
    expect(res.replyText).toContain('never asks for Aadhaar, PAN, or bank account numbers');
  });

  it('processes audio recordings via Gemini inlineData and verifies scheme grounding', async () => {
    const res = await handleVoiceAudioQuery(
      {
        audioBase64: 'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////',
        mimeType: 'audio/webm',
        preferredLanguage: 'hi',
      },
      students,
      {
        client: makeMockClient({
          heardTranscript: 'प्रगति छात्रवृत्ति की पात्रता क्या है',
          replyText: 'एआईसीटीई प्रगति छात्रवृत्ति योजना छात्राओं के लिए है जिनकी पारिवारिक आय आठ लाख रुपये से कम है।',
          replyLang: 'hi',
          matchedSchemeSlug: 'aicte-pragati-scholarship',
          machineTranslated: true,
        }),
      }
    );

    expect(res.ok).toBe(true);
    expect(res.heardTranscript).toBe('प्रगति छात्रवृत्ति की पात्रता क्या है');
    expect(res.replyLang).toBe('hi');
    expect(res.matchedSchemeSlug).toBe('aicte-pragati-scholarship');
    expect(res.machineTranslated).toBe(true);
  });
});
