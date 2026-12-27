const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const AUTH_TOKEN_KEY = 'scheme_agent_auth_token';

export function getStoredAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredAuthToken(token) {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage failures
  }
}

async function requestJson(path, options = {}) {
  const token = getStoredAuthToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with HTTP ${response.status}`);
  }
  return data;
}

export function checkBackendHealth() {
  return requestJson('/api/health');
}

export function fetchSchemes(category = '') {
  const query = category ? `?category=${encodeURIComponent(category)}` : '';
  return requestJson(`/api/schemes${query}`);
}

export function checkSchemeLive(slug, answers = {}) {
  return requestJson(`/api/schemes/${encodeURIComponent(slug)}/check`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  });
}

export function evaluateSchemeAnswers(slug, answers = {}, comparison = null) {
  return requestJson(`/api/schemes/${encodeURIComponent(slug)}/evaluate`, {
    method: 'POST',
    body: JSON.stringify({ answers, comparison }),
  });
}

export function submitAdaptiveTurn(slug, payload = {}) {
  return requestJson(`/api/schemes/${encodeURIComponent(slug)}/adaptive-turn`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchEvaluationReport() {
  return requestJson('/api/evaluation');
}

export function runAgentOrchestrator(payload = {}) {
  return requestJson('/api/agent/run', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyDocumentOcr(payload = {}) {
  return requestJson('/api/ocr/verify-document', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function authSignup(payload) {
  return requestJson('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function authSignin(payload) {
  return requestJson('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function authMe() {
  return requestJson('/api/auth/me');
}

export function authForgotPassword(email) {
  return requestJson('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function authResetPassword(payload) {
  return requestJson('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchSavedChecklists() {
  return requestJson('/api/user/checklists');
}

export function saveCloudChecklist(payload) {
  return requestJson('/api/user/checklists', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteCloudChecklist(id) {
  return requestJson(`/api/user/checklists/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchSavedEvalReports() {
  return requestJson('/api/user/eval-reports');
}

export function saveCloudEvalReport(payload) {
  return requestJson('/api/user/eval-reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteCloudEvalReport(id) {
  return requestJson(`/api/user/eval-reports/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function askYourSiriVoice(
  transcript,
  preferredLanguage = 'en',
  activeSchemeSlug = null,
  history = []
) {
  return requestJson('/api/voice-assistant', {
    method: 'POST',
    body: JSON.stringify({ transcript, preferredLanguage, activeSchemeSlug, history }),
  });
}

export function askYourSiriAudio(
  audioBase64,
  mimeType = 'audio/webm',
  preferredLanguage = 'en',
  activeSchemeSlug = null,
  history = []
) {
  return requestJson('/api/voice-assistant/audio', {
    method: 'POST',
    body: JSON.stringify({ audioBase64, mimeType, preferredLanguage, activeSchemeSlug, history }),
  });
}
