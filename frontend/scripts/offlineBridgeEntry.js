import students from '../../backend/seeds/students.json';
import farmers from '../../backend/seeds/farmers.json';
import women from '../../backend/seeds/women.json';
import {
  compareRulesWithSaved,
  evaluateEligibility,
  buildPersonalisedChecklist,
} from '../../backend/src/engine/index.js';

const ALL_SCHEMES = [...students, ...farmers, ...women];
const ORIGINAL_FETCH = window.fetch.bind(window);
const LOCAL_BACKEND_ORIGIN = 'http://localhost:5001';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function handleOfflineApi(pathname, init = {}) {
  if (pathname === '/api/health') {
    return jsonResponse({ ok: true, service: 'scheme-discovery-agent-standalone', mode: 'offline' });
  }

  if (pathname === '/api/schemes') {
    return jsonResponse({ schemes: ALL_SCHEMES });
  }

  const checkMatch = pathname.match(/^\/api\/schemes\/([^/]+)\/check$/);
  if (checkMatch) {
    const slug = decodeURIComponent(checkMatch[1]);
    const scheme = ALL_SCHEMES.find((s) => s.slug === slug);
    if (!scheme) return jsonResponse({ error: 'Scheme not found' }, 404);

    const body = init.body ? JSON.parse(init.body) : {};
    const answers = body.answers || {};
    const comparison = compareRulesWithSaved(scheme, {
      ok: false,
      reason: 'Standalone HTML preview (backend server not running)',
    });
    const savedEvaluation = evaluateEligibility(scheme.rules, answers);
    const checklist = buildPersonalisedChecklist(scheme, savedEvaluation, comparison);

    return jsonResponse({
      scheme,
      comparison,
      evaluation: {
        savedEvaluation,
        liveEvaluation: null,
        nextQuestions: savedEvaluation.nextQuestions,
        checklist,
      },
    });
  }

  const evalMatch = pathname.match(/^\/api\/schemes\/([^/]+)\/evaluate$/);
  if (evalMatch) {
    const slug = decodeURIComponent(evalMatch[1]);
    const scheme = ALL_SCHEMES.find((s) => s.slug === slug);
    if (!scheme) return jsonResponse({ error: 'Scheme not found' }, 404);

    const body = init.body ? JSON.parse(init.body) : {};
    const answers = body.answers || {};
    const comparison = body.comparison || null;
    const savedEvaluation = evaluateEligibility(scheme.rules, answers);
    const checklist = buildPersonalisedChecklist(scheme, savedEvaluation, comparison);

    return jsonResponse({
      scheme,
      evaluation: {
        savedEvaluation,
        liveEvaluation: null,
        nextQuestions: savedEvaluation.nextQuestions,
        checklist,
      },
    });
  }

  if (pathname === '/api/voice-assistant') {
    const body = init.body ? JSON.parse(init.body) : {};
    const transcript = String(body.transcript || '').trim();
    const preferredLanguage = body.preferredLanguage === 'hi' ? 'hi' : 'en';
    const isHi = preferredLanguage === 'hi' || /[\u0900-\u097F]/.test(transcript);

    if (/\b(aadhaar|aadhar|pan|bank\s*account|ifsc)\b/i.test(transcript)) {
      return jsonResponse({
        ok: true,
        replyLang: isHi ? 'hi' : 'en',
        replyText: isHi
          ? 'सुरक्षा के लिए, यह ऐप कभी भी आधार, पैन या बैंक खाता संख्या नहीं पूछता।'
          : 'For your safety, this app never asks for Aadhaar, PAN, or bank account numbers.',
        matchedSchemeSlug: null,
        officialUrl: null,
        machineTranslated: false,
      });
    }

    const q = transcript.toLowerCase();
    const matched =
      ALL_SCHEMES.find(
        (s) =>
          q.includes(s.slug.replace(/-/g, ' ')) ||
          q.includes(s.name.toLowerCase()) ||
          s.name.toLowerCase().split(/\s+/).some((w) => w.length > 4 && q.includes(w))
      ) ||
      (body.activeSchemeSlug ? ALL_SCHEMES.find((s) => s.slug === body.activeSchemeSlug) : null);

    if (matched) {
      return jsonResponse({
        ok: true,
        replyLang: isHi ? 'hi' : 'en',
        replyText: isHi
          ? `ऑफ़लाइन पूर्वावलोकन मोड: ${matched.nameHi}। लाभ: ${matched.benefitsHi}। सटीक पात्रता और लाइव जेमिनी जांच के लिए बैकएंड सर्वर चालू करें।`
          : `Offline preview mode: ${matched.name}. Benefits: ${matched.benefits}. Start the backend server for live Gemini voice responses and live source checks.`,
        matchedSchemeSlug: matched.slug,
        matchedSchemeName: isHi ? matched.nameHi : matched.name,
        officialUrl: matched.officialUrl,
        machineTranslated: isHi,
      });
    }

    return jsonResponse({
      ok: true,
      replyLang: isHi ? 'hi' : 'en',
      replyText: isHi
        ? 'ऑफ़लाइन पूर्वावलोकन मोड सक्रिय है। पूर्ण जेमिनी वॉइस उत्तरों के लिए बैकएंड सर्वर चालू करें, या किसी योजना का नाम बोलें।'
        : 'Offline preview mode is active. Start the backend server for full Gemini voice responses, or say a scheme name like PM Kisan, Ujjwala, or Vidyalaxmi.',
      matchedSchemeSlug: null,
      officialUrl: null,
      machineTranslated: false,
    });
  }

  if (pathname === '/api/voice-assistant/audio') {
    const body = init.body ? JSON.parse(init.body) : {};
    const isHi = body.preferredLanguage === 'hi';
    return jsonResponse({
      ok: true,
      heardTranscript: '',
      replyLang: isHi ? 'hi' : 'en',
      replyText: isHi
        ? 'वॉइस ऑडियो को समझने के लिए कृपया बैकएंड सर्वर (port 5001) चालू रखें और Chrome में http://localhost:5174/ खोलें।'
        : 'To process live voice recordings with Gemini, make sure the backend server is running on port 5001 and open http://localhost:5174/ in Chrome.',
      matchedSchemeSlug: null,
      officialUrl: null,
      machineTranslated: false,
    });
  }

  return null;
}

window.fetch = async function patchedFetch(input, init) {
  const rawUrl = typeof input === 'string' ? input : input?.url || '';
  if (!rawUrl.includes('/api/')) {
    return ORIGINAL_FETCH(input, init);
  }

  const urlObj = new URL(rawUrl, window.location.origin === 'null' ? LOCAL_BACKEND_ORIGIN : window.location.origin);
  const pathname = urlObj.pathname;

  // Try backend first (either same-origin Vite proxy or localhost:5001), and fall back cleanly if unreachable
  try {
    const targetUrl =
      rawUrl.startsWith('/api/') && !['5173', '5174', '5175', '4173'].includes(window.location.port)
        ? `${LOCAL_BACKEND_ORIGIN}${rawUrl}`
        : input;
    const res = await ORIGINAL_FETCH(targetUrl, init);
    if (res.ok) return res;
  } catch {
    // Backend not running — fall through to embedded seed data + JS rule engine
  }

  const offline = handleOfflineApi(pathname, init);
  if (offline) return offline;

  return ORIGINAL_FETCH(input, init);
};
