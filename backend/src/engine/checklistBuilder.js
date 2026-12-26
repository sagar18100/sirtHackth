/**
 * Builds a personalised application checklist from the scheme details,
 * deterministic JS evaluation result, and user answers.
 * User must review and approve the checklist before opening the official portal.
 * The app NEVER submits an application.
 */
export function buildPersonalisedChecklist(scheme, evaluation, comparison = null) {
  const items = [];
  const status = evaluation?.status || 'Need more information';

  // 1. Eligibility & rule verification step
  if (status === 'Eligible') {
    items.push({
      id: 'eligibility-confirmed',
      category: 'eligibility',
      textEn: `Confirm your eligibility details match the cited rules for ${scheme.name}.`,
      textHi: `पुष्टि करें कि आपकी पात्रता जानकारी ${scheme.nameHi} के उद्धृत नियमों से मेल खाती है।`,
    });
  } else if (status === 'Not eligible') {
    items.push({
      id: 'ineligible-review',
      category: 'eligibility',
      textEn: 'Based on your answers, you do not currently meet all criteria. Review the official page if an exception applies to your category.',
      textHi: 'आपके उत्तरों के अनुसार आप वर्तमान में सभी मानदंड पूरे नहीं करते। यदि आपकी श्रेणी के लिए कोई अपवाद लागू हो तो आधिकारिक पृष्ठ देखें।',
    });
  } else {
    items.push({
      id: 'complete-questions',
      category: 'eligibility',
      textEn: 'Answer the remaining eligibility questions above before proceeding.',
      textHi: 'आगे बढ़ने से पहले ऊपर दिए गए शेष पात्रता प्रश्नों का उत्तर दें।',
    });
  }

  // 2. If live comparison found rule changes or fallback
  if (comparison?.hasChanges) {
    items.push({
      id: 'confirm-changed-rules',
      category: 'verification',
      textEn: 'Live official rules differ from the saved record. Open and verify the updated rule on the official source page before applying.',
      textHi: 'आधिकारिक पृष्ठ के नियम सहेजे गए रिकॉर्ड से भिन्न हैं। आवेदन करने से पहले आधिकारिक स्रोत पृष्ठ पर अद्यतन नियम की पुष्टि करें।',
    });
  } else if (comparison && !comparison.liveCheckOk) {
    items.push({
      id: 'confirm-fallback',
      category: 'verification',
      textEn: `Live check failed (${comparison.verificationStatus}). Confirm current rules and deadlines directly on the official page.`,
      textHi: `लाइव जांच विफल रही (${comparison.verificationStatus})। कृपया आधिकारिक पृष्ठ पर वर्तमान नियम और तिथियां सत्यापित करें।`,
    });
  }

  // 3. Deadline check (never invent dates; handle "Not found")
  const hasStart = scheme.startDate && scheme.startDate !== 'Not found';
  const hasLast = scheme.lastDate && scheme.lastDate !== 'Not found';
  if (hasStart || hasLast) {
    items.push({
      id: 'deadline-check',
      category: 'timeline',
      textEn: `Check application window — Start date: ${scheme.startDate || 'Not found'}, Last date: ${scheme.lastDate || 'Not found'}.`,
      textHi: `आवेदन अवधि जांचें — प्रारंभ तिथि: ${scheme.startDate === 'Not found' ? 'नहीं मिला' : scheme.startDate}, अंतिम तिथि: ${scheme.lastDate === 'Not found' ? 'नहीं मिला' : scheme.lastDate}।`,
    });
  } else {
    items.push({
      id: 'deadline-not-found',
      category: 'timeline',
      textEn: 'Application start/last dates were not found on the source page. Check the official portal for the active window.',
      textHi: 'स्रोत पृष्ठ पर आवेदन की प्रारंभ/अंतिम तिथि नहीं मिली। सक्रिय अवधि के लिए आधिकारिक पोर्टल देखें।',
    });
  }

  // 4. Documents preparation (never ask user to enter Aadhaar/PAN/bank numbers here)
  const docsEn = Array.isArray(scheme.documents) ? scheme.documents : ['Not found'];
  const docsHi = Array.isArray(scheme.documentsHi) ? scheme.documentsHi : ['नहीं मिला'];

  if (docsEn.length === 1 && docsEn[0] === 'Not found') {
    items.push({
      id: 'documents-not-found',
      category: 'documents',
      textEn: 'Required document list was not found on the source page. Verify required documents on the official portal before starting.',
      textHi: 'स्रोत पृष्ठ पर आवश्यक दस्तावेजों की सूची नहीं मिली। आवेदन शुरू करने से पहले आधिकारिक पोर्टल पर दस्तावेज जांचें।',
    });
  } else {
    docsEn.forEach((doc, idx) => {
      items.push({
        id: `doc-${idx + 1}`,
        category: 'documents',
        textEn: `Keep ready for official portal submission: ${doc}`,
        textHi: `आधिकारिक पोर्टल पर जमा करने के लिए तैयार रखें: ${docsHi[idx] || doc}`,
      });
    });
  }

  // 5. Privacy & manual submission reminder
  items.push({
    id: 'privacy-portal-reminder',
    category: 'safety',
    textEn: 'This app never collects Aadhaar, PAN, or bank numbers and never submits applications. You will submit directly on the official government portal.',
    textHi: 'यह ऐप कभी भी आधार, पैन या बैंक खाता संख्या नहीं मांगता और न ही आवेदन जमा करता है। आप स्वयं आधिकारिक सरकारी पोर्टल पर आवेदन करेंगे।',
  });

  const portalTarget =
    scheme.portalUrl && scheme.portalUrl !== 'Not found'
      ? scheme.portalUrl
      : scheme.officialUrl;

  return {
    schemeSlug: scheme.slug,
    schemeName: scheme.name,
    schemeNameHi: scheme.nameHi,
    status,
    benefits: scheme.benefits,
    benefitsHi: scheme.benefitsHi,
    documents: docsEn,
    documentsHi: docsHi,
    startDate: scheme.startDate || 'Not found',
    lastDate: scheme.lastDate || 'Not found',
    officialUrl: scheme.officialUrl,
    portalUrl: portalTarget,
    items,
    requiresApproval: true,
    neverAutoSubmits: true,
  };
}
