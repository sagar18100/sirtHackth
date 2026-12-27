import { evaluateEligibility } from './evaluator.js';

const KEYWORD_SYNONYMS = {
  student: ['scholarship', 'class', 'school', 'college', 'degree', 'diploma', 'aicte', 'education', 'loan', 'nirf', 'nmmss', 'pragati', 'saksham', 'vidyalaxmi'],
  farmer: ['farmer', 'farming', 'crop', 'land', 'hectare', 'kisan', 'agriculture', 'solar', 'pump', 'pension', 'pm-kisan', 'pm-kmy', 'kusum', 'aif'],
  women: ['woman', 'women', 'female', 'girl', 'mother', 'pregnant', 'lactating', 'lpg', 'ujjwala', 'sukanya', 'maternity', 'entrepreneur', 'pmmvy', 'stand-up'],
  pwd: ['disability', 'disabled', 'pwd', 'divyang', 'divyangjan', 'wheelchair', 'hearing', 'assistive', 'adip', 'niramaya', 'gharaunda', 'samarth', 'autism', 'cerebral'],
};

const CATEGORY_HINTS = [
  { category: 'Students', terms: ['student', 'scholarship', 'class', 'school', 'college', 'degree', 'diploma', 'study', 'studying', 'education', 'छात्र', 'छात्रवृत्ति', 'स्कूल', 'कक्षा'] },
  { category: 'Farmers', terms: ['farmer', 'farming', 'kisan', 'crop', 'land', 'hectare', 'agriculture', 'solar', 'pump', 'किसान', 'खेती', 'भूमि', 'फसल', 'सौर'] },
  { category: 'Women', terms: ['woman', 'women', 'girl', 'female', 'daughter', 'mother', 'pregnant', 'lpg', 'gas', 'maternity', 'business', 'entrepreneur', 'महिला', 'बालिका', 'गर्भवती', 'उज्ज्वला', 'मातृत्व'] },
  { category: 'PwD', terms: ['pwd', 'disability', 'disabled', 'divyang', 'divyangjan', 'wheelchair', 'adip', 'niramaya', 'gharaunda', 'samarth', 'autism', 'cerebral', 'दिव्यांग', 'व्हीलचेयर', 'निरामया'] },
];

/**
 * Extracts basic numeric/categorical hints from a free-text discovery query
 * for deterministic fallback when Gemini is unavailable.
 */
export function extractDiscoveryHints(query = '') {
  const low = String(query || '').toLowerCase();
  const hints = {};

  const classMatch = low.match(/\bclass\s*(\d{1,2})\b|\bgrade\s*(\d{1,2})\b|कक्षा\s*(\d{1,2})/i);
  if (classMatch) {
    hints.currentClass = Number(classMatch[1] || classMatch[2] || classMatch[3]);
  }

  const lakhMatch = low.match(/(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|लाख)/i);
  if (lakhMatch) {
    hints.annualFamilyIncome = Math.round(Number(lakhMatch[1]) * 100000);
  }

  const haMatch = low.match(/(\d+(?:\.\d+)?)\s*(hectare|hectares|ha|हेक्टेयर)/i);
  if (haMatch) {
    hints.landHoldingHectares = Number(haMatch[1]);
  }

  const ageMatch = low.match(/\bage\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:yr|yrs|year|years)\s*old\b/i);
  if (ageMatch) {
    hints.age = Number(ageMatch[1] || ageMatch[2]);
  }

  if (/\b(sc)\b/i.test(low)) hints.socialCategory = 'sc';
  else if (/\b(st)\b/i.test(low)) hints.socialCategory = 'st';
  else if (/\b(obc)\b/i.test(low)) hints.socialCategory = 'obc';

  if (/\b(female|woman|women|girl|daughter|mother|महिला|छात्रा|बालिका)\b/i.test(low)) {
    hints.gender = 'female';
  }
  if (/\b(govt|government)\s*school\b/i.test(low)) hints.schoolType = 'government';
  if (/\b(farmer|farming|kisan|किसान)\b/i.test(low)) {
    hints.isFarmer = true;
    hints.hasCultivableLand = true;
  }
  if (/\b(solar|pump|सौर)\b/i.test(low)) hints.wantsSolarPumpOrGridSolarPlant = true;
  if (/\b(pregnant|lactating|maternity|गर्भवती)\b/i.test(low)) hints.isPregnantOrLactatingMother = true;
  if (/\b(disabled|differently abled|divyang|pwd|दिव्यांग)\b/i.test(low)) {
    hints.isDifferentlyAbled = true;
    hints.isPersonWithDisability = true;
  }
  if (/\b(lpg|gas|cylinder|ujjwala|उज्ज्वला)\b/i.test(low)) hints.hasExistingLpgInHousehold = false;

  return hints;
}

/**
 * Matches and ranks schemes deterministically against a query and captured facts.
 * Runs the real JS evaluator on each candidate so status is never guessed.
 */
export function matchSchemesForUser(allSchemes = [], query = '', answers = {}, options = {}) {
  const low = String(query || '').toLowerCase();
  const excludeSlug = options.excludeSlug || null;
  const preferredCategory = options.category || null;
  const limit = options.limit ?? 5;
  const combinedFacts = { ...extractDiscoveryHints(query), ...(answers || {}) };

  const hintedCategories = new Set();
  for (const ch of CATEGORY_HINTS) {
    if (ch.terms.some((t) => low.includes(t))) {
      hintedCategories.add(ch.category);
    }
  }
  if (preferredCategory) hintedCategories.add(preferredCategory);

  const queryTokens = low
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored = [];
  for (const scheme of allSchemes) {
    if (!scheme || scheme.slug === excludeSlug) continue;
    if (preferredCategory && scheme.category !== preferredCategory) continue;

    let relevance = 0;
    if (hintedCategories.has(scheme.category)) relevance += 4;

    const ruleHay = (scheme.rules || [])
      .map((r) => `${r.condition || ''} ${r.labelEn || ''} ${r.labelHi || ''}`)
      .join(' ');
    const hay = `${scheme.slug} ${scheme.name} ${scheme.nameHi} ${scheme.category} ${scheme.benefits} ${scheme.benefitsHi} ${ruleHay}`.toLowerCase();
    for (const tok of queryTokens) {
      if (hay.includes(tok)) relevance += 2;
    }

    const catKey = scheme.category.toLowerCase();
    for (const syn of KEYWORD_SYNONYMS[catKey] || []) {
      if (low.includes(syn) && hay.includes(syn)) relevance += 1;
    }

    const evalRes = evaluateEligibility(scheme.rules || [], combinedFacts, scheme);

    // Count how many rules already evaluated with real user facts
    const passedCount = evalRes.citedRules.filter((r) => r.outcome === 'pass').length;
    const failedCount = evalRes.citedRules.filter((r) => r.outcome === 'fail').length;
    if (evalRes.status === 'Eligible') relevance += 15;
    else if (passedCount > 0 && failedCount === 0) relevance += passedCount * 5;
    else if (evalRes.status === 'Not Eligible') relevance -= 4;

    // Exclude completely irrelevant schemes when a query was given
    if (!preferredCategory && queryTokens.length > 0 && relevance <= 0 && passedCount === 0) {
      continue;
    }

    scored.push({
      slug: scheme.slug,
      name: scheme.name,
      nameHi: scheme.nameHi,
      category: scheme.category,
      officialUrl: scheme.officialUrl,
      benefits: scheme.benefits,
      benefitsHi: scheme.benefitsHi,
      startDate: scheme.startDate,
      lastDate: scheme.lastDate,
      relevanceScore: relevance,
      status: evalRes.status,
      passedRules: passedCount,
      totalRules: (scheme.rules || []).length,
      missingFields: evalRes.missingFields,
      failedRule: evalRes.failedRules[0]?.condition || null,
    });
  }

  scored.sort((a, b) => {
    const rank = { Eligible: 3, 'Cannot Determine': 2, 'Not Eligible': 1 };
    const rDiff = (rank[b.status] || 0) - (rank[a.status] || 0);
    if (rDiff !== 0) return rDiff;
    return b.relevanceScore - a.relevanceScore;
  });

  return {
    capturedHints: combinedFacts,
    matches: scored.slice(0, limit),
  };
}

/**
 * Finds alternative schemes (same category first, then cross-category)
 * when a user is Not Eligible for a scheme — reusing already-captured facts.
 */
export function findAlternativeSchemes(allSchemes = [], failedScheme, answers = {}, limit = 3) {
  if (!failedScheme) return [];
  const sameCat = matchSchemesForUser(allSchemes, failedScheme.category, answers, {
    category: failedScheme.category,
    excludeSlug: failedScheme.slug,
    limit: limit + 2,
  }).matches.filter((m) => m.status !== 'Not Eligible');

  if (sameCat.length >= limit) return sameCat.slice(0, limit);

  const crossCat = matchSchemesForUser(allSchemes, '', answers, {
    excludeSlug: failedScheme.slug,
    limit: 6,
  }).matches.filter(
    (m) =>
      m.status !== 'Not Eligible' &&
      m.passedRules > 0 &&
      !sameCat.some((s) => s.slug === m.slug)
  );

  return [...sameCat, ...crossCat].slice(0, limit);
}
