import { NOT_FOUND_OFFICIAL } from '../validation/schemeSchema.js';
import { evaluateSingleRule, isUnknownAnswer } from './evaluator.js';

function matchesCondition(requiredWhen, answers = {}) {
  if (!requiredWhen?.field) return true;
  const raw = answers[requiredWhen.field];
  if (raw === undefined || raw === null || raw === '' || isUnknownAnswer(raw)) {
    // Keep conditional docs flagged as "if applicable" when condition isn't known yet
    return 'maybe';
  }
  const res = evaluateSingleRule(requiredWhen, raw, answers);
  return res.outcome === 'pass';
}

/**
 * Builds a personalised application checklist from the scheme details,
 * deterministic JS evaluation result, comparison metadata, and user answers.
 * User must review and approve the checklist before it is finalized or opened.
 * The app NEVER submits an application automatically.
 */
export function buildPersonalisedChecklist(
  scheme,
  evaluation,
  comparison = null,
  answers = {}
) {
  const items = [];
  const status = evaluation?.status || 'Cannot Determine';
  const safeAnswers = answers && typeof answers === 'object' ? answers : {};

  // 1. Eligibility outcome summary step
  if (status === 'Eligible') {
    items.push({
      id: 'eligibility-confirmed',
      category: 'eligibility',
      textEn: `Confirm your eligibility details match the cited official rules for ${scheme.name}.`,
      textHi: `पुष्टि करें कि आपकी पात्रता जानकारी ${scheme.nameHi} के उद्धृत आधिकारिक नियमों से मेल खाती है।`,
      sourceUrl: scheme.officialUrl,
    });
  } else if (status === 'Not Eligible') {
    items.push({
      id: 'ineligible-review',
      category: 'eligibility',
      textEn:
        'Based on your answers, you do not currently meet all eligibility criteria (after checking official exceptions). Review the failed rule citation on the official page before applying elsewhere.',
      textHi:
        'आपके उत्तरों के अनुसार (आधिकारिक अपवादों की जांच के बाद) आप वर्तमान में सभी मानदंड पूरे नहीं करते। आधिकारिक पृष्ठ पर नियम की पुष्टि करें।',
      sourceUrl: scheme.officialUrl,
    });
  } else {
    const missingLabel = (evaluation?.missingFields || []).join(', ');
    items.push({
      id: 'complete-questions',
      category: 'eligibility',
      textEn: missingLabel
        ? `Cannot determine yet. Clarify the missing/unknown information before applying: ${missingLabel}.`
        : 'Answer the remaining eligibility questions before proceeding.',
      textHi: missingLabel
        ? `अभी निर्णय संभव नहीं। आवेदन से पहले छूटी/अज्ञात जानकारी स्पष्ट करें: ${missingLabel}।`
        : 'आगे बढ़ने से पहले शेष पात्रता प्रश्नों का उत्तर दें।',
      sourceUrl: scheme.officialUrl,
    });
  }

  // 2. Live verification status note
  if (comparison?.hasChanges) {
    items.push({
      id: 'confirm-changed-rules',
      category: 'verification',
      textEn:
        'Live official rules differ from the saved record. Verify the updated rule directly on the official source page before applying.',
      textHi:
        'आधिकारिक पृष्ठ के नियम सहेजे गए रिकॉर्ड से भिन्न हैं। आवेदन करने से पहले आधिकारिक स्रोत पृष्ठ पर अद्यतन नियम की पुष्टि करें।',
      sourceUrl: scheme.officialUrl,
    });
  } else if (comparison && !comparison.liveCheckOk) {
    items.push({
      id: 'confirm-fallback',
      category: 'verification',
      textEn: `Live check failed (${comparison.verificationStatus}). Confirm current rules and deadlines directly on the official page.`,
      textHi: `लाइव जांच विफल रही (${comparison.verificationStatus})। कृपया आधिकारिक पृष्ठ पर वर्तमान नियम और तिथियां सत्यापित करें।`,
      sourceUrl: scheme.officialUrl,
    });
  }

  // 3. Deadline check with source citation
  const deadlineInfo = scheme.deadlineInfo || {};
  const startDate = deadlineInfo.startDate || scheme.startDate || NOT_FOUND_OFFICIAL;
  const lastDate = deadlineInfo.lastDate || scheme.lastDate || NOT_FOUND_OFFICIAL;
  const deadlineSource = deadlineInfo.sourceUrl || NOT_FOUND_OFFICIAL;
  const hasRealDate =
    startDate !== 'Not found' &&
    startDate !== NOT_FOUND_OFFICIAL &&
    lastDate !== 'Not found' &&
    lastDate !== NOT_FOUND_OFFICIAL;

  if (hasRealDate) {
    items.push({
      id: 'deadline-check',
      category: 'timeline',
      textEn: `Check application window — Start: ${startDate}, Last date: ${lastDate}.`,
      textHi: `आवेदन अवधि जांचें — प्रारंभ: ${startDate}, अंतिम तिथि: ${lastDate}।`,
      sourceUrl: deadlineSource,
      supportingText: deadlineInfo.supportingText || NOT_FOUND_OFFICIAL,
      lastCheckedDate: deadlineInfo.lastCheckedDate || null,
    });
  } else {
    items.push({
      id: 'deadline-not-found',
      category: 'timeline',
      textEn:
        'Application start/last dates: Not found in official source. Check the official portal for the active window.',
      textHi:
        'आवेदन प्रारंभ/अंतिम तिथि आधिकारिक स्रोत में नहीं मिली। सक्रिय अवधि के लिए आधिकारिक पोर्टल देखें।',
      sourceUrl: scheme.officialUrl,
      supportingText: NOT_FOUND_OFFICIAL,
    });
  }

  // 4. Personalised document checklist (filters conditional docs based on user answers!)
  const structuredDocs =
    Array.isArray(scheme.documentItems) && scheme.documentItems.length > 0
      ? scheme.documentItems
      : (Array.isArray(scheme.documents) ? scheme.documents : [])
          .filter((d) => d && d !== 'Not found' && d !== NOT_FOUND_OFFICIAL)
          .map((d, idx) => ({
            name: d,
            nameHi: (Array.isArray(scheme.documentsHi) && scheme.documentsHi[idx]) || d,
            sourceUrl: NOT_FOUND_OFFICIAL,
            supportingText: NOT_FOUND_OFFICIAL,
            lastCheckedDate: null,
          }));

  const personalisedDocuments = [];
  for (const doc of structuredDocs) {
    const cond = matchesCondition(doc.requiredWhen, safeAnswers);
    if (cond === false) continue; // Skip document not needed for this user!
    personalisedDocuments.push({
      name: doc.name,
      nameHi: doc.nameHi || doc.name,
      conditionalNote:
        cond === 'maybe' && doc.requiredWhen
          ? `If applicable (${doc.requiredWhen.field})`
          : null,
      sourceUrl: doc.sourceUrl || NOT_FOUND_OFFICIAL,
      supportingText: doc.supportingText || NOT_FOUND_OFFICIAL,
      lastCheckedDate: doc.lastCheckedDate || null,
    });
  }

  if (personalisedDocuments.length === 0) {
    items.push({
      id: 'documents-not-found',
      category: 'documents',
      textEn:
        'Required documents: Not found in official source. Verify required documents on the official portal before starting.',
      textHi:
        'आवश्यक दस्तावेज आधिकारिक स्रोत में नहीं मिले। आवेदन शुरू करने से पहले आधिकारिक पोर्टल पर दस्तावेज जांचें।',
      sourceUrl: scheme.officialUrl,
      supportingText: NOT_FOUND_OFFICIAL,
    });
  } else {
    personalisedDocuments.forEach((doc, idx) => {
      const suffixEn = doc.conditionalNote ? ` [${doc.conditionalNote}]` : '';
      items.push({
        id: `doc-${idx + 1}`,
        category: 'documents',
        textEn: `Keep ready for official portal submission: ${doc.name}${suffixEn}`,
        textHi: `आधिकारिक पोर्टल पर जमा करने के लिए तैयार रखें: ${doc.nameHi}`,
        sourceUrl: doc.sourceUrl,
        supportingText: doc.supportingText,
        lastCheckedDate: doc.lastCheckedDate,
      });
    });
  }

  // 5. Concrete next steps
  const portalTarget =
    scheme.portalUrl &&
    scheme.portalUrl !== 'Not found' &&
    scheme.portalUrl !== NOT_FOUND_OFFICIAL
      ? scheme.portalUrl
      : scheme.officialUrl;

  const nextStepsEn =
    status === 'Eligible'
      ? [
          'Review every cited eligibility rule and your personalised document list below.',
          'Approve & finalize this checklist to unlock the official application portal button.',
          `Open ${portalTarget} directly and submit your application manually before the deadline.`,
        ]
      : status === 'Cannot Determine'
        ? [
            'Gather the missing/unknown details listed above.',
            'Re-run the eligibility check or confirm your case directly on the official portal.',
            `Official reference: ${scheme.officialUrl}`,
          ]
        : [
            'Review the failed rule citation and verify whether any state-specific update applies.',
            'Do not spend time submitting if you do not meet the cited rule.',
            'Check other schemes in this category that match your profile.',
          ];

  const nextStepsHi =
    status === 'Eligible'
      ? [
          'नीचे दिए गए सभी उद्धृत नियमों और व्यक्तिगत दस्तावेज सूची की समीक्षा करें।',
          'आधिकारिक आवेदन पोर्टल बटन खोलने के लिए इस चेकलिस्ट को स्वीकृत व अंतिम रूप दें।',
          `समयसीमा से पहले स्वयं ${portalTarget} पर जाकर आवेदन जमा करें।`,
        ]
      : status === 'Cannot Determine'
        ? [
            'ऊपर सूचीबद्ध छूटी/अज्ञात जानकारी एकत्र करें।',
            'पात्रता जांच फिर से चलाएं या आधिकारिक पोर्टल पर अपनी स्थिति की पुष्टि करें।',
            `आधिकारिक संदर्भ: ${scheme.officialUrl}`,
          ]
        : [
            'असफल नियम का उद्धरण देखें और पुष्टि करें कि कोई राज्य-विशिष्ट अद्यतन लागू तो नहीं है।',
            'यदि आप नियम पूरा नहीं करते हैं तो आवेदन में समय न गंवाएं।',
            'अपनी प्रोफ़ाइल के अनुकूल अन्य योजनाएं देखें।',
          ];

  // 6. Privacy & manual submission reminder
  items.push({
    id: 'privacy-portal-reminder',
    category: 'safety',
    textEn:
      'Human approval required: Review and approve this checklist before finalizing. This app never collects Aadhaar, PAN, or bank numbers and never auto-submits applications.',
    textHi:
      'मानव स्वीकृति आवश्यक: अंतिम रूप देने से पहले इस चेकलिस्ट की समीक्षा और स्वीकृति दें। यह ऐप आधार, पैन या बैंक नंबर नहीं लेता और स्वतः आवेदन जमा नहीं करता।',
    sourceUrl: scheme.officialUrl,
  });

  return {
    schemeSlug: scheme.slug,
    schemeName: scheme.name,
    schemeNameHi: scheme.nameHi,
    status,
    benefits: scheme.benefits,
    benefitsHi: scheme.benefitsHi,
    documents: personalisedDocuments.map((d) => d.name),
    documentsHi: personalisedDocuments.map((d) => d.nameHi),
    documentItems: personalisedDocuments,
    startDate,
    lastDate,
    deadlineInfo: {
      startDate,
      lastDate,
      sourceUrl: deadlineSource,
      supportingText: deadlineInfo.supportingText || NOT_FOUND_OFFICIAL,
      lastCheckedDate: deadlineInfo.lastCheckedDate || null,
    },
    nextStepsEn,
    nextStepsHi,
    officialUrl: scheme.officialUrl,
    portalUrl: portalTarget,
    items,
    requiresApproval: true,
    neverAutoSubmits: true,
    approvalState: 'draft',
  };
}
