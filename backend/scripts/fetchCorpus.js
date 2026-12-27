import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchSchemeLive, normalizeWhitespace } from '../src/services/liveFetcher.js';
import { NOT_FOUND_OFFICIAL } from '../src/validation/schemeSchema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const seedsDir = path.join(backendRoot, 'seeds');
const corpusDir = path.join(backendRoot, 'corpus');
const snapshotsDir = path.join(corpusDir, 'snapshots');

const SEED_FILES = ['students.json', 'farmers.json', 'women.json', 'pwd.json'];

function normForMatch(text) {
  return normalizeWhitespace(text)
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

async function runCorpusFetch() {
  fs.mkdirSync(snapshotsDir, { recursive: true });
  const checkedDate = new Date().toISOString().slice(0, 10);
  const report = {
    generatedAt: new Date().toISOString(),
    checkedDate,
    totalSchemes: 0,
    readableCount: 0,
    unreadableCount: 0,
    schemes: [],
  };

  for (const fileName of SEED_FILES) {
    const filePath = path.join(seedsDir, fileName);
    const schemes = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    for (const scheme of schemes) {
      report.totalSchemes += 1;
      const result = await fetchSchemeLive(scheme, { timeoutMs: 12000 });
      const entry = {
        slug: scheme.slug,
        name: scheme.name,
        category: scheme.category,
        officialUrl: scheme.officialUrl,
        readable: result.ok,
        contentType: result.contentType || null,
        textLength: result.textLength || 0,
        errorType: result.ok ? null : result.errorType,
        error: result.ok ? null : result.reason,
        quoteChecks: [],
      };

      if (result.ok) {
        report.readableCount += 1;
        const snapshotPath = path.join(snapshotsDir, `${scheme.slug}.txt`);
        fs.writeFileSync(snapshotPath, result.text, 'utf-8');

        const normPage = normForMatch(result.text);
        let matchedQuotes = 0;
        for (const rule of scheme.rules || []) {
          const quoteText = rule.supportingText || rule.quote || '';
          const matched = quoteText.length >= 8 && normPage.includes(normForMatch(quoteText));
          if (matched) matchedQuotes += 1;
          entry.quoteChecks.push({
            field: rule.field,
            matchedVerbatim: matched,
          });
        }
        entry.matchedQuotes = matchedQuotes;
        entry.totalRules = (scheme.rules || []).length;

        scheme.corpusStatus = {
          readable: true,
          lastFetchedAt: result.fetchedAt,
          sourceUrl: scheme.officialUrl,
          contentType: result.contentType || null,
          textLength: result.textLength || 0,
          errorType: null,
          error: null,
        };

        // Stamp verified verbatim rule citations with official source & check date
        scheme.rules = (scheme.rules || []).map((rule, idx) => {
          const quoteMatched = entry.quoteChecks[idx]?.matchedVerbatim;
          return {
            ...rule,
            condition: rule.condition || rule.labelEn || rule.field,
            sourceUrl: rule.sourceUrl || scheme.officialUrl,
            supportingText: rule.supportingText || rule.quote || NOT_FOUND_OFFICIAL,
            lastCheckedDate: quoteMatched ? checkedDate : rule.lastCheckedDate || null,
          };
        });
      } else {
        report.unreadableCount += 1;
        scheme.corpusStatus = {
          readable: false,
          lastFetchedAt: new Date().toISOString(),
          sourceUrl: scheme.officialUrl,
          contentType: result.contentType || null,
          textLength: result.textLength || 0,
          errorType: result.errorType || 'fetch_failed',
          error: result.reason || 'Could not retrieve readable text from official source.',
        };
      }

      report.schemes.push(entry);
    }

    fs.writeFileSync(filePath, `${JSON.stringify(schemes, null, 2)}\n`, 'utf-8');
  }

  const reportPath = path.join(corpusDir, 'report.json');
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');

  console.log(
    `Corpus check complete: ${report.readableCount}/${report.totalSchemes} readable, ${report.unreadableCount} unreadable.`
  );
  for (const s of report.schemes) {
    if (s.readable) {
      console.log(
        `  [OK] ${s.slug} (${s.textLength} chars, ${s.matchedQuotes}/${s.totalRules} rule quotes matched verbatim)`
      );
    } else {
      console.log(`  [UNREADABLE] ${s.slug} (${s.errorType}): ${s.error}`);
    }
  }
}

runCorpusFetch().catch((err) => {
  console.error('Corpus fetch failed:', err.message);
  process.exit(1);
});
