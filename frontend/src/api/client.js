const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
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
