import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOT_FOUND_OFFICIAL } from '../src/validation/schemeSchema.js';
import { extractTextFromResponse, normalizeWhitespace } from '../src/services/liveFetcher.js';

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

function loadSnapshot(fileName) {
  const p = path.join(snapshotsDir, fileName);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : '';
}

function findMatchingSentence(text, phrases = []) {
  if (!text) return null;
  const sentences = text.split(/(?<=[.?!])\s+/);
  for (const phrase of phrases) {
    const target = norm(phrase);
    if (target.length < 4) continue;
    const hit = sentences.find((s) => norm(s).includes(target));
    if (hit && hit.trim().length <= 360) return hit.trim();
    const normText = norm(text);
    const idx = normText.indexOf(target);
    if (idx !== -1) {
      return text.slice(Math.max(0, idx - 30), Math.min(text.length, idx + phrase.length + 60)).trim();
    }
  }
  return null;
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

// Candidate verbatim search phrases per document concept for primary + secondary snapshots
function docSearchPhrases(docName) {
  const base = docName.split('(')[0].trim();
  const phrases = [base];
  const low = docName.toLowerCase();
  if (low.includes('land ownership')) phrases.push('land records', 'seeding of land records', 'land ownership');
  if (low.includes('e-kyc')) phrases.push('e-KYC verification', 'e-KYC');
  if (low.includes('bank account') || low.includes('passbook')) phrases.push('bank account', 'linking bank accounts', 'passbook');
  if (low.includes('aadhaar')) phrases.push('Aadhaar', 'One-Time Registration');
  if (low.includes('mobile')) phrases.push('mobile number');
  if (low.includes('deprivation declaration')) phrases.push('deprivation declaration');
  if (low.includes('ration card')) phrases.push('Ration Card');
  if (low.includes('proof of address')) phrases.push('Self Declaration as per Annexure I', 'address proof', 'Proof of Address');
  if (low.includes('kyc')) phrases.push('Know Your Customer', 'KYC');
  if (low.includes('income certificate')) phrases.push('income certificate', 'parental income');
  if (low.includes('marksheet') || low.includes('class vii')) phrases.push('Class VII', 'marksheet');
  if (low.includes('disability')) phrases.push('disability', 'differently abled');
  if (low.includes('project report') || low.includes('dpr')) phrases.push('project report', 'DPR');
  if (low.includes('identity proof')) phrases.push('Identity proof', 'Proof of Identity');
  if (low.includes('residence proof')) phrases.push('Residence proof');
  if (low.includes('birth certificate')) phrases.push('Birth certificate');
  if (low.includes('category/caste') || low.includes('caste certificate')) phrases.push('SC/ST', 'caste certificate');
  return phrases;
}

const DEADLINE_PHRASES = [
  'open for student applications since June 1, 2026',
  'till November 15, 2026',
  'last date',
  'closing date',
  'deadline',
  'attains the age of 10 years',
  'open the account immediately after the birth',
];

async function fetchSecondarySnapshot(url, cacheName) {
  const cachedPath = path.join(snapshotsDir, cacheName);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SchemeDiscoveryAgent/1.0)' },
    });
    if (!res.ok) return loadSnapshot(cacheName);
    const { text } = await extractTextFromResponse(res, url);
    if (text && text.length >= 100) {
      fs.writeFileSync(cachedPath, text, 'utf-8');
      return text;
    }
  } catch {
    // Use cached snapshot if available
  } finally {
    clearTimeout(timer);
  }
  return loadSnapshot(cacheName);
}

async function main() {
  fs.mkdirSync(snapshotsDir, { recursive: true });

  // Fetch readable secondary official portals once
  const nspText = await fetchSecondarySnapshot('https://scholarships.gov.in', '_secondary_scholarships_gov_in.txt');
  const standupText = await fetchSecondarySnapshot('https://www.standupmitra.in', '_secondary_standupmitra_in.txt');

  const SECONDARY_BY_SCHEME = {
    'nmmss-scholarship': [{ url: 'https://scholarships.gov.in', text: nspText }],
    'aicte-pragati-scholarship': [{ url: 'https://scholarships.gov.in', text: nspText }],
    'aicte-saksham-scholarship': [{ url: 'https://scholarships.gov.in', text: nspText }],
    'stand-up-india-women': [{ url: 'https://www.standupmitra.in', text: standupText }],
  };

  const SEED_FILES = ['students.json', 'farmers.json', 'women.json', 'pwd.json'];
  let totalDocs = 0;
  let citedDocs = 0;
  let citedDeadlines = 0;
  let totalSchemes = 0;

  for (const fileName of SEED_FILES) {
    const filePath = path.join(seedsDir, fileName);
    const schemes = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    for (const scheme of schemes) {
      totalSchemes += 1;
      const primarySnap = loadSnapshot(`${scheme.slug}.txt`);
      const sources = [
        { url: scheme.officialUrl, text: primarySnap },
        ...(SECONDARY_BY_SCHEME[scheme.slug] || []).filter((s) => s.text && s.text.length >= 100),
      ];
      const schemeExceptions = EXCEPTIONS_BY_SCHEME[scheme.slug] || {};

      scheme.rules = (scheme.rules || []).map((rule) => {
        const configured = (schemeExceptions[rule.field] || []).map((ex) => ({
          ...ex,
          sourceUrl: scheme.officialUrl,
          lastCheckedDate: findMatchingSentence(primarySnap, [ex.supportingText]) ? checkedDate : null,
        }));
        const quote = rule.supportingText || rule.quote || NOT_FOUND_OFFICIAL;
        return {
          ...rule,
          condition: rule.condition || rule.labelEn || rule.field,
          exceptions: configured,
          supportingText: quote,
          sourceUrl: rule.sourceUrl || scheme.officialUrl,
          lastCheckedDate: findMatchingSentence(primarySnap, [quote]) ? checkedDate : rule.lastCheckedDate || null,
        };
      });

      const docsEn = Array.isArray(scheme.documents) ? scheme.documents : [];
      const docsHi = Array.isArray(scheme.documentsHi) ? scheme.documentsHi : [];
      scheme.documentItems = docsEn
        .filter((d) => d && d !== 'Not found' && d !== NOT_FOUND_OFFICIAL)
        .map((docName, idx) => {
          totalDocs += 1;
          const phrases = docSearchPhrases(docName);
          let matchedSource = null;
          let matchedQuote = null;
          for (const src of sources) {
            const hit = findMatchingSentence(src.text, phrases);
            if (hit) {
              matchedSource = src.url;
              matchedQuote = hit;
              break;
            }
          }
          if (matchedSource) citedDocs += 1;
          const cond =
            CONDITIONAL_DOCS[docName] ||
            (scheme.slug === 'nmmss-scholarship' && docName.toLowerCase().includes('caste certificate')
              ? { field: 'socialCategory', operator: 'in', value: ['sc', 'st', 'obc'] }
              : undefined);
          return {
            name: docName,
            nameHi: docsHi[idx] || docName,
            ...(cond ? { requiredWhen: cond } : {}),
            sourceUrl: matchedSource || NOT_FOUND_OFFICIAL,
            supportingText: matchedQuote || NOT_FOUND_OFFICIAL,
            lastCheckedDate: matchedSource ? checkedDate : null,
          };
        });

      let deadlineSource = null;
      let deadlineQuote = null;
      for (const src of sources) {
        const hit = findMatchingSentence(src.text, DEADLINE_PHRASES);
        if (hit) {
          deadlineSource = src.url;
          deadlineQuote = hit;
          break;
        }
      }
      if (deadlineSource) citedDeadlines += 1;
      scheme.deadlineInfo = {
        startDate: scheme.startDate || NOT_FOUND_OFFICIAL,
        lastDate: scheme.lastDate || NOT_FOUND_OFFICIAL,
        sourceUrl: deadlineSource || NOT_FOUND_OFFICIAL,
        supportingText: deadlineQuote || NOT_FOUND_OFFICIAL,
        lastCheckedDate: deadlineSource ? checkedDate : null,
      };
    }

    fs.writeFileSync(filePath, `${JSON.stringify(schemes, null, 2)}\n`, 'utf-8');
  }

  console.log(
    `Citation enrichment complete: ${citedDocs}/${totalDocs} documents cited verbatim, ${citedDeadlines}/${totalSchemes} schemes with deadline citation.`
  );
}

main().catch((err) => {
  console.error('Citation enrichment failed:', err.message);
  process.exit(1);
});
