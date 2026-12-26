import * as cheerio from 'cheerio';
import pdfParse from 'pdf-parse';

const DEFAULT_TIMEOUT_MS = 10000;

export function normalizeWhitespace(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildNameCandidates(scheme) {
  const rawName = scheme.sourceLanguage === 'hi' ? scheme.nameHi : scheme.name;
  const candidates = new Set();

  if (rawName) {
    const clean = rawName.trim();
    candidates.add(clean);
    // Core name without parenthetical abbreviation e.g. "National Means-cum-Merit Scholarship Scheme"
    const withoutParen = clean.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (withoutParen.length >= 6) {
      candidates.add(withoutParen);
    }
    // Abbreviation inside parentheses if >= 4 chars e.g. "NMMSS", "PMFBY", "PM-KISAN"
    const parenMatch = clean.match(/\(([^)]+)\)/);
    if (parenMatch && parenMatch[1].trim().length >= 4) {
      candidates.add(parenMatch[1].trim());
    }
  }

  return [...candidates].map((c) => c.toLowerCase());
}

const ELIGIBILITY_PATTERNS = {
  en: /\b(eligibility|eligible|eligibility criteria|who can apply|exclusion criteria|ineligible)\b/i,
  hi: /(पात्रता|पात्र|अर्हता|योग्यता)/,
};

/**
 * Validates that extracted page text is non-empty, contains the scheme name,
 * and contains an eligibility section in the page's language.
 */
export function validateFetchedPageText(text, scheme) {
  const normalized = normalizeWhitespace(text);

  if (normalized.length < 100) {
    return {
      ok: false,
      errorType: 'empty_or_js_only',
      reason: 'Fetched page contains no readable text (possibly JavaScript-rendered or empty).',
    };
  }

  const lower = normalized.toLowerCase();
  const nameCandidates = buildNameCandidates(scheme);
  const hasSchemeName = nameCandidates.some((candidate) => lower.includes(candidate));

  if (!hasSchemeName) {
    return {
      ok: false,
      errorType: 'missing_scheme_name',
      reason: `Fetched page text lacks the scheme name ("${scheme.name}").`,
    };
  }

  const lang = scheme.sourceLanguage === 'hi' ? 'hi' : 'en';
  const eligibilityRegex = ELIGIBILITY_PATTERNS[lang] || ELIGIBILITY_PATTERNS.en;

  if (!eligibilityRegex.test(normalized)) {
    return {
      ok: false,
      errorType: 'missing_eligibility_section',
      reason: `Fetched page text lacks an eligibility section in language "${lang}".`,
    };
  }

  return { ok: true };
}

/**
 * Extracts plain text from an HTTP Response (HTML via cheerio, or PDF via pdf-parse).
 */
export async function extractTextFromResponse(response, url) {
  const contentType = (response.headers?.get?.('content-type') || '').toLowerCase();
  const isPdf = contentType.includes('application/pdf') || String(url).toLowerCase().split('?')[0].endsWith('.pdf');

  if (isPdf) {
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const parsed = await pdfParse(buffer);
    return {
      contentType: contentType || 'application/pdf',
      text: normalizeWhitespace(parsed.text),
    };
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  $('script, style, noscript, iframe, svg').remove();
  const bodyText = $('body').text() || $.root().text();

  return {
    contentType: contentType || 'text/html',
    text: normalizeWhitespace(bodyText),
  };
}

/**
 * Fetches a scheme's official URL live with a strict 10-second timeout,
 * extracts HTML/PDF text, and validates scheme name + eligibility section.
 */
export async function fetchSchemeLive(scheme, options = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const url = scheme?.officialUrl;

  if (!url) {
    return {
      ok: false,
      errorType: 'missing_url',
      reason: 'Scheme does not have an officialUrl.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SchemeDiscoveryAgent/1.0)',
        Accept: 'text/html,application/pdf,*/*',
      },
    });

    if (!response.ok) {
      return {
        ok: false,
        errorType: 'http_error',
        status: response.status,
        reason: `Official URL returned HTTP ${response.status}.`,
      };
    }

    const { contentType, text } = await extractTextFromResponse(response, url);
    const validation = validateFetchedPageText(text, scheme);

    if (!validation.ok) {
      return {
        ok: false,
        errorType: validation.errorType,
        reason: validation.reason,
        contentType,
        textLength: text.length,
      };
    }

    return {
      ok: true,
      url,
      contentType,
      text,
      textLength: text.length,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('abort');
    return {
      ok: false,
      errorType: isTimeout ? 'timeout' : 'network_error',
      reason: isTimeout
        ? `Fetch timed out after ${timeoutMs}ms.`
        : `Fetch failed: ${err?.message || 'Unknown error'}`,
    };
  } finally {
    clearTimeout(timer);
  }
}
