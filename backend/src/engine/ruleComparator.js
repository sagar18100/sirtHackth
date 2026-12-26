function normalizeVal(value) {
  if (Array.isArray(value)) {
    return [...value].map((v) => String(v).trim().toLowerCase()).sort();
  }
  if (typeof value === 'string') {
    return value.trim().toLowerCase();
  }
  return value;
}

function rulesAreEquivalent(a, b) {
  if (!a || !b) return false;
  if (a.field !== b.field || a.operator !== b.operator) return false;
  return JSON.stringify(normalizeVal(a.value)) === JSON.stringify(normalizeVal(b.value));
}

export function formatVerificationStatus(scheme) {
  if (scheme?.verified && scheme?.lastVerified) {
    const dateObj = new Date(scheme.lastVerified);
    if (!Number.isNaN(dateObj.getTime())) {
      const dateStr = dateObj.toISOString().slice(0, 10);
      return {
        verified: true,
        dateLabel: dateStr,
        dateLabelHi: dateStr,
      };
    }
  }
  return {
    verified: false,
    dateLabel: 'Unverified',
    dateLabelHi: 'असत्यापित (Unverified)',
  };
}

/**
 * Compares live-extracted rules against the saved MongoDB scheme record.
 *
 * Rules:
 * - If fetch or AI failed -> returns fallback mode with exact required notice.
 * - Never silently picks one when saved and live rules differ -> returns both and warns user.
 * - Missing or rejected rule means "could_not_check", NEVER "rule_changed".
 */
export function compareRulesWithSaved(savedScheme, liveResult) {
  const verification = formatVerificationStatus(savedScheme);

  if (!liveResult || !liveResult.ok) {
    const fallbackMessageEn = `Live check failed. Result based on data verified on ${verification.dateLabel}. Confirm on the official page.`;
    const fallbackMessageHi = `लाइव जांच विफल रही। परिणाम ${verification.dateLabelHi} पर आधारित डेटा से है। आधिकारिक पृष्ठ पर पुष्टि करें।`;

    return {
      mode: 'fallback',
      liveCheckOk: false,
      failureReason: liveResult?.reason || 'Live check failed',
      verificationStatus: verification.dateLabel,
      bannerEn: fallbackMessageEn,
      bannerHi: fallbackMessageHi,
      officialUrl: savedScheme.officialUrl,
      hasChanges: false,
      couldNotCheckCount: savedScheme.rules.length,
      comparisons: savedScheme.rules.map((r) => ({
        status: 'could_not_check',
        field: r.field,
        savedRule: r,
        liveRule: null,
        noteEn: 'Could not check live (fetch or AI extraction failed).',
        noteHi: 'लाइव जांच नहीं हो सकी (पेज लोड या एआई निष्कर्षण विफल रहा)।',
      })),
      rejectedLiveRules: liveResult?.rejectedRules || [],
      rulesForEvaluation: savedScheme.rules,
      liveRulesForComparison: null,
    };
  }

  const savedRules = savedScheme.rules || [];
  const acceptedLiveRules = liveResult.acceptedRules || [];
  const rejectedLiveRules = liveResult.rejectedRules || [];

  const matchedLiveIndices = new Set();
  const comparisons = [];

  for (const savedRule of savedRules) {
    // 1. Try exact (field, operator) match first
    let liveIdx = acceptedLiveRules.findIndex(
      (lr, idx) => !matchedLiveIndices.has(idx) && lr.field === savedRule.field && lr.operator === savedRule.operator
    );

    // 2. Otherwise try any unmatched live rule on the same field (indicates operator/value change)
    if (liveIdx === -1) {
      liveIdx = acceptedLiveRules.findIndex(
        (lr, idx) => !matchedLiveIndices.has(idx) && lr.field === savedRule.field
      );
    }

    if (liveIdx === -1) {
      // Missing or rejected on live page => "could not check", NOT "rule changed"
      comparisons.push({
        status: 'could_not_check',
        field: savedRule.field,
        savedRule,
        liveRule: null,
        noteEn: 'Could not check this rule on the live page (missing or quote not verified).',
        noteHi: 'आधिकारिक पृष्ठ पर इस नियम की जांच नहीं हो सकी (अनुपलब्ध या उद्धरण असत्यापित)।',
      });
      continue;
    }

    matchedLiveIndices.add(liveIdx);
    const liveRule = acceptedLiveRules[liveIdx];

    if (rulesAreEquivalent(savedRule, liveRule)) {
      comparisons.push({
        status: 'unchanged',
        field: savedRule.field,
        savedRule,
        liveRule,
        noteEn: 'Matches saved record.',
        noteHi: 'सहेजे गए रिकॉर्ड से मेल खाता है।',
      });
    } else {
      comparisons.push({
        status: 'changed',
        field: savedRule.field,
        savedRule,
        liveRule,
        noteEn: 'Live rule differs from saved record. Review both and confirm on the official page.',
        noteHi: 'लाइव नियम सहेजे गए रिकॉर्ड से भिन्न है। दोनों की समीक्षा करें और आधिकारिक पृष्ठ पर पुष्टि करें।',
      });
    }
  }

  // Any extra live rules not present in saved record
  acceptedLiveRules.forEach((liveRule, idx) => {
    if (!matchedLiveIndices.has(idx)) {
      comparisons.push({
        status: 'added',
        field: liveRule.field,
        savedRule: null,
        liveRule,
        noteEn: 'Additional rule found on the live official page.',
        noteHi: 'लाइव आधिकारिक पृष्ठ पर अतिरिक्त नियम मिला।',
      });
    }
  });

  const hasChanges = comparisons.some((c) => c.status === 'changed' || c.status === 'added');
  const couldNotCheckCount = comparisons.filter((c) => c.status === 'could_not_check').length;

  let bannerEn = `Live check succeeded. Record status: ${verification.dateLabel}.`;
  let bannerHi = `लाइव जांच सफल रही। रिकॉर्ड स्थिति: ${verification.dateLabelHi}।`;

  if (hasChanges) {
    bannerEn =
      'Warning: Rules extracted from the official page differ from the saved record. Both versions are shown below—never rely on one silently. Confirm on the official page.';
    bannerHi =
      'चेतावनी: आधिकारिक पृष्ठ से प्राप्त नियम सहेजे गए रिकॉर्ड से भिन्न हैं। नीचे दोनों संस्करण दिखाए गए हैं—कृपया आधिकारिक पृष्ठ पर पुष्टि करें।';
  } else if (couldNotCheckCount > 0) {
    bannerEn = `Live check completed. ${couldNotCheckCount} rule(s) could not be checked on the live page (shown as "Could not check", not treated as changed). Record status: ${verification.dateLabel}.`;
    bannerHi = `लाइव जांच पूर्ण हुई। ${couldNotCheckCount} नियम की लाइव पृष्ठ पर जांच नहीं हो सकी (इन्हें "जांच नहीं हो सकी" के रूप में दिखाया गया है)। रिकॉर्ड स्थिति: ${verification.dateLabelHi}।`;
  }

  return {
    mode: hasChanges ? 'diff_warning' : 'live_ok',
    liveCheckOk: true,
    verificationStatus: verification.dateLabel,
    bannerEn,
    bannerHi,
    officialUrl: savedScheme.officialUrl,
    hasChanges,
    couldNotCheckCount,
    comparisons,
    rejectedLiveRules,
    // Saved rules remain available; if changes exist, UI evaluates & displays both without silently picking one
    rulesForEvaluation: savedScheme.rules,
    liveRulesForComparison: hasChanges ? acceptedLiveRules : null,
  };
}
