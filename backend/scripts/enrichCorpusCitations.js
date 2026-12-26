import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOT_FOUND_OFFICIAL } from '../src/validation/schemeSchema.js';
import { normalizeWhitespace } from '../src/services/liveFetcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const seedsDir = path.join(backendRoot, 'seeds');
const snapshotsDir = path.join(backendRoot, 'corpus', 'snapshots');
const checkedDate = new Date().toISOString().slice(0, 10);

function norm(t) {
  return normalizeWhitespace(t)
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

function loadSnapshot(slug) {
  const p = path.join(snapshotsDir, `${slug}.txt`);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : '';
}

function hasVerbatim(snapshot, quote) {
  if (!snapshot || !quote || quote === NOT_FOUND_OFFICIAL) return false;
  return norm(snapshot).includes(norm(quote));
}

const EXCEPTIONS_BY_SCHEME = {
  'nmmss-scholarship': {
    class7Percentage: [
      {
        description: '5-percentage point relaxation for SC/ST students (minimum 50% instead of 55%)',
        descriptionHi: 'अनुसूचित जाति/जनजाति (SC/ST) छात्रों के लिए 5% की छूट (55% के स्थान पर न्यूनतम 50%)',
        field: 'socialCategory',
        operator: 'in',
        value: ['sc', 'st'],
        overrideValue: 50,
        supportingText:
          'For appearing in the selection test, students must have secured at least 55 per cent marks or equivalent grade in Class VII, with a 5-percentage point relaxation for SC/ST students.',
      },
    ],
  },
  'sukanya-samriddhi-yojana': {
    existingFamilySsyAccounts: [
      {
        description: 'More than 2 family accounts are allowed in case of twins or triplets',
        descriptionHi: 'जुड़वां या तिड़वां बच्चों के मामले में 2 से अधिक खातों की अनुमति है',
        field: 'hasTwinsOrTriplets',
        operator: 'boolean',
        value: true,
        waivesRule: true,
        supportingText:
          'However, there is an exception allowed for more accounts in case of twins or triplets.',
      },
    ],
  },
};

const DEADLINE_QUOTES = {
  'nmmss-scholarship':
    'The National Scholarship Portal (NSP) has been open for student applications since June 1, 2026.',
};

const CONDITIONAL_DOCS = {
  'Caste certificate': { field: 'socialCategory', operator: 'in', value: ['sc', 'st', 'obc'] },
  'Category/Caste certificate (for SC/ST applicants)': {
    field: 'entrepreneurCategory',
    operator: 'in',
    value: ['sc', 'st'],
  },
  'Disability Certificate (>= 40% benchmark disability) from competent authority': {
    field: 'isDifferentlyAbled',
    operator: 'boolean',
    value: true,
  },
  'Proof of Address (if address differs from Aadhaar; migrant self-declaration per Annexure I)': {
    field: 'isMigrantOrDifferentAddress',
    operator: 'boolean',
    value: true,
  },
};

const SEED_FILES = ['students.json', 'farmers.json', 'women.json'];

for (const fileName of SEED_FILES) {
  const filePath = path.join(seedsDir, fileName);
  const schemes = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

  for (const scheme of schemes) {
    const snap = loadSnapshot(scheme.slug);
    const schemeExceptions = EXCEPTIONS_BY_SCHEME[scheme.slug] || {};

    scheme.rules = (scheme.rules || []).map((rule) => {
      const configured = (schemeExceptions[rule.field] || []).map((ex) => ({
        ...ex,
        sourceUrl: scheme.officialUrl,
        lastCheckedDate: hasVerbatim(snap, ex.supportingText) ? checkedDate : null,
      }));
      const quote = rule.supportingText || rule.quote || NOT_FOUND_OFFICIAL;
      return {
        ...rule,
        condition: rule.condition || rule.labelEn || rule.field,
        exceptions: configured,
        supportingText: quote,
        sourceUrl: rule.sourceUrl || scheme.officialUrl,
        lastCheckedDate: hasVerbatim(snap, quote) ? checkedDate : rule.lastCheckedDate || null,
      };
    });

    // Build structured documentItems with honest citations
    const docsEn = Array.isArray(scheme.documents) ? scheme.documents : [];
    const docsHi = Array.isArray(scheme.documentsHi) ? scheme.documentsHi : [];
    scheme.documentItems = docsEn
      .filter((d) => d && d !== 'Not found' && d !== NOT_FOUND_OFFICIAL)
      .map((docName, idx) => {
        // Check if the document name (or a clean core phrase) appears verbatim in the fetched snapshot
        const shortPhrase = docName.split('(')[0].trim();
        const foundInSnap = shortPhrase.length >= 6 && hasVerbatim(snap, shortPhrase);
        const cond = CONDITIONAL_DOCS[docName];
        return {
          name: docName,
          nameHi: docsHi[idx] || docName,
          ...(cond ? { requiredWhen: cond } : {}),
          sourceUrl: foundInSnap ? scheme.officialUrl : NOT_FOUND_OFFICIAL,
          supportingText: foundInSnap ? shortPhrase : NOT_FOUND_OFFICIAL,
          lastCheckedDate: foundInSnap ? checkedDate : null,
        };
      });

    // Special check for NMMSS caste certificate conditional phrasing
    if (scheme.slug === 'nmmss-scholarship') {
      const casteItem = scheme.documentItems.find((d) =>
        d.name.toLowerCase().includes('caste certificate')
      );
      if (casteItem) {
        casteItem.requiredWhen = { field: 'socialCategory', operator: 'in', value: ['sc', 'st', 'obc'] };
      }
    }

    // Build structured deadlineInfo with honest citations
    const deadlineQuote = DEADLINE_QUOTES[scheme.slug];
    const deadlineFound = deadlineQuote && hasVerbatim(snap, deadlineQuote);
    scheme.deadlineInfo = {
      startDate: scheme.startDate || NOT_FOUND_OFFICIAL,
      lastDate: scheme.lastDate || NOT_FOUND_OFFICIAL,
      sourceUrl: deadlineFound ? scheme.officialUrl : NOT_FOUND_OFFICIAL,
      supportingText: deadlineFound ? deadlineQuote : NOT_FOUND_OFFICIAL,
      lastCheckedDate: deadlineFound ? checkedDate : null,
    };
  }

  fs.writeFileSync(filePath, `${JSON.stringify(schemes, null, 2)}\n`, 'utf-8');
}

console.log('Enriched all 12 schemes with structured exceptions, documentItems, and deadlineInfo.');
