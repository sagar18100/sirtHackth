const PROFILE_KEY = 'scheme_agent_profile_v1';
const CHECKLIST_PREFIX = 'scheme_agent_checklist_';

const FORBIDDEN_KEYS = [
  'aadhaar',
  'aadhar',
  'pan',
  'bank',
  'account',
  'ifsc',
  'phone',
  'mobile',
  'address',
  'name',
  'email',
];

function isSafeProfileKey(key) {
  const low = String(key || '').toLowerCase();
  return !FORBIDDEN_KEYS.some((blocked) => low.includes(blocked));
}

function isPersistableValue(val) {
  if (val === undefined || val === null || val === '') return false;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === "i don't know" || low === 'unknown' || low === 'पता नहीं') return false;
    if (/\b\d{10,16}\b/.test(low.replace(/[\s-]/g, ''))) return false;
  }
  return true;
}

export function loadSavedProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object') return {};
    const clean = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (isSafeProfileKey(k) && isPersistableValue(v)) clean[k] = v;
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveProfileFacts(facts = {}) {
  try {
    const current = loadSavedProfile();
    const next = { ...current };
    for (const [k, v] of Object.entries(facts || {})) {
      if (isSafeProfileKey(k) && isPersistableValue(v)) {
        next[k] = v;
      }
    }
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return loadSavedProfile();
  }
}

export function clearSavedProfile() {
  try {
    localStorage.removeItem(PROFILE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadChecklistState(schemeSlug) {
  if (!schemeSlug) return { checkedItems: {}, ocrVerifiedItems: {} };
  try {
    const raw = localStorage.getItem(`${CHECKLIST_PREFIX}${schemeSlug}`);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      checkedItems:
        parsed?.checkedItems && typeof parsed.checkedItems === 'object'
          ? parsed.checkedItems
          : {},
      ocrVerifiedItems:
        parsed?.ocrVerifiedItems && typeof parsed.ocrVerifiedItems === 'object'
          ? parsed.ocrVerifiedItems
          : {},
    };
  } catch {
    return { checkedItems: {}, ocrVerifiedItems: {} };
  }
}

export function saveChecklistState(schemeSlug, checkedItems = {}, ocrVerifiedItems = {}) {
  if (!schemeSlug) return;
  try {
    localStorage.setItem(
      `${CHECKLIST_PREFIX}${schemeSlug}`,
      JSON.stringify({ checkedItems, ocrVerifiedItems })
    );
  } catch {
    // Ignore storage errors
  }
}
