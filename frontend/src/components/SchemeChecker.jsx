import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  checkSchemeLive,
  evaluateSchemeAnswers,
  submitAdaptiveTurn,
  runAgentOrchestrator,
} from '../api/client.js';
import AgentToolTrace from './AgentToolTrace.jsx';
import DocumentOcrPanel from './DocumentOcrPanel.jsx';
import { getBeneficiaryImage } from '../utils/beneficiaryImages.js';
import {
  loadSavedProfile,
  saveProfileFacts,
  clearSavedProfile,
  loadChecklistState,
  saveChecklistState,
} from '../utils/userProfileStorage.js';

const SENSITIVE_DOC_REGEX =
  /\b(aadhaar|aadhar|pan\s*card|pan\s*number|bank\s*account|passbook|cancelled\s*cheque|account\s*number|ifsc)\b|(आधार|पैन|बैंक\s*खाता|पासबुक)/i;

function formatRuleText(rule, isHi) {
  if (!rule) return '—';
  const label = isHi ? rule.labelHi || rule.labelEn || rule.field : rule.condition || rule.labelEn || rule.field;
  return `${label} (${rule.field} ${rule.operator} ${JSON.stringify(rule.value)})`;
}

function EvaluationBlock({ title, evaluation, isHi, t, schemeOfficialUrl }) {
  if (!evaluation) return null;

  const badgeClass =
    evaluation.status === 'Eligible'
      ? 'badge-success'
      : evaluation.status === 'Not Eligible'
        ? 'badge-danger'
        : 'badge-warning';

  const statusText =
    evaluation.status === 'Eligible'
      ? 'Eligible'
      : evaluation.status === 'Not Eligible'
        ? 'Not Eligible'
        : 'Cannot Determine';

  const reasons = isHi ? evaluation.reasonsHi : evaluation.reasonsEn;

  return (
    <div className="card fade-in">
      <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.75rem' }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <span className={`badge ${badgeClass}`} style={{ fontSize: '0.9rem', padding: '0.35rem 0.85rem' }}>
          {statusText}
        </span>
      </div>

      {evaluation.status === 'Cannot Determine' && evaluation.missingFields?.length > 0 && (
        <div className="banner banner-warning" style={{ marginBottom: '0.75rem' }}>
          <strong>{isHi ? 'अस्पष्ट / छूटी जानकारी:' : 'Exact missing / unknown information:'}</strong>{' '}
          {evaluation.missingFields.join(', ')}
        </div>
      )}

      <h4>{t('checker.reasonsHeading')}</h4>
      <ul>
        {(reasons || []).map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>

      <h4>{t('checker.citedRulesHeading')}</h4>
      {(evaluation.citedRules || []).map((cr, idx) => {
        const citeUrl = cr.sourceUrl && cr.sourceUrl !== 'Not found in official source'
          ? cr.sourceUrl
          : schemeOfficialUrl;
        return (
          <div key={`${cr.field}-${idx}`} className="comparison-item">
            <div className="meta-row" style={{ justifyContent: 'space-between' }}>
              <strong>{isHi ? cr.labelHi || cr.labelEn : cr.condition || cr.labelEn || cr.field}</strong>
              <span
                className={`badge ${
                  cr.outcome === 'pass'
                    ? 'badge-success'
                    : cr.outcome === 'fail'
                      ? 'badge-danger'
                      : 'badge-warning'
                }`}
              >
                {cr.outcome}
              </span>
            </div>

            {cr.exceptionApplied && (
              <div className="meta-row" style={{ marginTop: '0.35rem' }}>
                <span className="badge badge-primary">
                  {isHi ? 'आधिकारिक अपवाद लागू:' : 'Official exception applied:'}{' '}
                  {isHi ? cr.exceptionApplied.descriptionHi || cr.exceptionApplied.description : cr.exceptionApplied.description}
                </span>
              </div>
            )}

            <div className="quote-block">
              <span style={{ fontStyle: 'normal', fontWeight: 600 }}>
                {t('checker.quoteLabel')}{' '}
              </span>
              “{cr.supportingText || cr.quote || 'Not found in official source'}”
            </div>

            <div className="citation-meta-row">
              {citeUrl && /^https?:\/\//.test(citeUrl) ? (
                <a href={citeUrl} target="_blank" rel="noopener noreferrer">
                  {t('schemeCard.officialSource')} ↗
                </a>
              ) : (
                <span>Not found in official source</span>
              )}
              <span>•</span>
              <span>
                {isHi ? 'अंतिम जांच:' : 'Last checked:'}{' '}
                {cr.lastCheckedDate || 'Not found in official source'}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function SchemeChecker({
  scheme,
  allSchemes = [],
  user = null,
  onSaveToCloud,
  onRequireAuth,
  onSelectScheme,
  onBack,
}) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language === 'hi';

  const [loadingLive, setLoadingLive] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [comparison, setComparison] = useState(null);
  const [evaluationData, setEvaluationData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [askedFields, setAskedFields] = useState([]);
  const [draftAnswers, setDraftAnswers] = useState({});
  const [inputMode, setInputMode] = useState('adaptive'); // 'adaptive' | 'form'
  const [chatLog, setChatLog] = useState([]);
  const [typedInput, setTypedInput] = useState('');
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [adaptiveDone, setAdaptiveDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkedItems, setCheckedItems] = useState({});
  const [checklistApproved, setChecklistApproved] = useState(false);
  const [approvedAt, setApprovedAt] = useState(null);
  const [copied, setCopied] = useState(false);
  const [retryCounter, setRetryCounter] = useState(0);
  const [agentTrace, setAgentTrace] = useState([]);
  const [agentMode, setAgentMode] = useState('deterministic_tool_chain');
  const [alternatives, setAlternatives] = useState([]);
  const [activeOcrItem, setActiveOcrItem] = useState(null);
  const [ocrVerifiedItems, setOcrVerifiedItems] = useState({});
  const [savedProfile, setSavedProfile] = useState(() => loadSavedProfile());
  const [cloudSavedMsg, setCloudSavedMsg] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem('scheme_agent_recent');
      const prev = raw ? JSON.parse(raw) : [];
      const next = [scheme.slug, ...(Array.isArray(prev) ? prev.filter((s) => s !== scheme.slug) : [])].slice(0, 3);
      localStorage.setItem('scheme_agent_recent', JSON.stringify(next));
    } catch {
      // Ignore storage failures
    }
  }, [scheme.slug]);

  useEffect(() => {
    let active = true;
    setLoadingLive(true);
    setErrorMsg('');
    setAnswers({});
    setAskedFields([]);
    setDraftAnswers({});
    setChatLog([]);
    setTypedInput('');
    setCurrentQuestion(null);
    setAdaptiveDone(false);
    const persistedList = loadChecklistState(scheme.slug);
    setCheckedItems(persistedList.checkedItems);
    setOcrVerifiedItems(persistedList.ocrVerifiedItems);
    setChecklistApproved(false);
    setApprovedAt(null);
    setCopied(false);
    setAgentTrace([]);
    setAlternatives([]);
    setActiveOcrItem(null);

    checkSchemeLive(scheme.slug, {})
      .then((res) => {
        if (!active) return;
        setComparison(res.comparison);
        setEvaluationData(res.evaluation);
        const firstQ = res.evaluation?.nextQuestions?.[0] || null;
        setCurrentQuestion(firstQ);
        setAdaptiveDone(!firstQ);
        if (firstQ) {
          setAskedFields([firstQ.field]);
          setChatLog([
            {
              role: 'assistant',
              text: isHi ? firstQ.promptHi : firstQ.promptEn,
              field: firstQ.field,
            },
          ]);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err.message || 'Failed to check scheme.');
      })
      .finally(() => {
        if (active) setLoadingLive(false);
      });

    return () => {
      active = false;
    };
  }, [scheme.slug, retryCounter]);

  useEffect(() => {
    saveChecklistState(scheme.slug, checkedItems, ocrVerifiedItems);
  }, [scheme.slug, checkedItems, ocrVerifiedItems]);

  const clearApproval = () => {
    setChecklistApproved(false);
    setApprovedAt(null);
  };

  const handleAdaptiveSubmit = async (explicitMessage = null) => {
    const message = (explicitMessage ?? typedInput).trim();
    if (!message || submitting || adaptiveDone) return;

    setSubmitting(true);
    setErrorMsg('');
    setChatLog((prev) => [...prev, { role: 'user', text: message }]);
    setTypedInput('');
    clearApproval();

    try {
      const res = await submitAdaptiveTurn(scheme.slug, {
        message,
        currentField: currentQuestion?.field || null,
        answers,
        askedFields,
        preferredLanguage: isHi ? 'hi' : 'en',
        comparison,
      });

      const nextAnswers = res.updatedAnswers || {};
      setAnswers(nextAnswers);
      setSavedProfile(saveProfileFacts(nextAnswers));
      setAskedFields(res.askedFields || []);
      setEvaluationData(res.evaluation);
      setCurrentQuestion(res.nextQuestion || null);
      setAdaptiveDone(Boolean(res.done));
      setChatLog((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: isHi ? res.assistantMessageHi : res.assistantMessageEn,
          aiUsed: res.aiUsed,
          unparsedReply: res.unparsedReply,
        },
      ]);

      // When definitively Not Eligible, trigger bounded agent orchestrator to find alternative schemes
      if (res.evaluation?.savedEvaluation?.status === 'Not Eligible') {
        try {
          const orch = await runAgentOrchestrator({
            query: `User is Not Eligible for ${scheme.name}. Suggest alternatives using captured facts.`,
            activeSchemeSlug: scheme.slug,
            answers: res.updatedAnswers || {},
            preferredLanguage: isHi ? 'hi' : 'en',
          });
          setAgentTrace(orch.toolTrace || []);
          setAgentMode(orch.mode || 'deterministic_tool_chain');
          setAlternatives(orch.alternatives || []);
        } catch {
          // Non-blocking: keep main verdict visible
        }
      }
    } catch (err) {
      setErrorMsg(err.message || 'Adaptive question turn failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDraftChange = (field, val) => {
    setDraftAnswers((prev) => ({ ...prev, [field]: val }));
  };

  const handleSubmitAnswers = async (e) => {
    e.preventDefault();
    const merged = { ...answers, ...draftAnswers };
    setSubmitting(true);
    setErrorMsg('');
    clearApproval();
    try {
      const res = await evaluateSchemeAnswers(scheme.slug, merged, comparison);
      setAnswers(merged);
      setSavedProfile(saveProfileFacts(merged));
      setDraftAnswers({});
      setEvaluationData(res.evaluation);
      const nextQ = res.evaluation?.nextQuestions?.[0] || null;
      setCurrentQuestion(nextQ);
      setAdaptiveDone(res.evaluation?.savedEvaluation?.status === 'Not Eligible' || !nextQ);

      if (res.evaluation?.savedEvaluation?.status === 'Not Eligible') {
        try {
          const orch = await runAgentOrchestrator({
            query: `User is Not Eligible for ${scheme.name}. Suggest alternatives using captured facts.`,
            activeSchemeSlug: scheme.slug,
            answers: merged,
            preferredLanguage: isHi ? 'hi' : 'en',
          });
          setAgentTrace(orch.toolTrace || []);
          setAgentMode(orch.mode || 'deterministic_tool_chain');
          setAlternatives(orch.alternatives || []);
        } catch {
          // Non-blocking
        }
      }
    } catch (err) {
      setErrorMsg(err.message || 'Evaluation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAnswers = async () => {
    setSubmitting(true);
    setErrorMsg('');
    clearApproval();
    try {
      const res = await evaluateSchemeAnswers(scheme.slug, {}, comparison);
      setAnswers({});
      setDraftAnswers({});
      setAgentTrace([]);
      setAlternatives([]);
      setEvaluationData(res.evaluation);
      const firstQ = res.evaluation?.nextQuestions?.[0] || null;
      setCurrentQuestion(firstQ);
      setAdaptiveDone(!firstQ);
      setAskedFields(firstQ ? [firstQ.field] : []);
      setChatLog(
        firstQ
          ? [{ role: 'assistant', text: isHi ? firstQ.promptHi : firstQ.promptEn, field: firstQ.field }]
          : []
      );
    } catch (err) {
      setErrorMsg(err.message || 'Reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprovalToggle = (checked) => {
    setChecklistApproved(checked);
    setApprovedAt(checked ? new Date().toLocaleString() : null);
  };

  const buildChecklistExportText = (checklist) => {
    const saved = evaluationData?.savedEvaluation;
    const citedLines = (saved?.citedRules || []).map(
      (cr, i) =>
        `  ${i + 1}. [${cr.outcome}] ${isHi ? cr.labelHi || cr.labelEn : cr.condition || cr.labelEn || cr.field}\n` +
        `     Quote: "${cr.supportingText || cr.quote || 'Not found in official source'}"\n` +
        `     Source: ${cr.sourceUrl || scheme.officialUrl} | Checked: ${cr.lastCheckedDate || 'Not found in official source'}`
    );
    const nextSteps = (isHi ? checklist.nextStepsHi : checklist.nextStepsEn) || [];

    return [
      `${isHi ? scheme.nameHi : scheme.name}`,
      `Verdict: ${saved?.status || 'Cannot Determine'}`,
      `Approved & Finalized at: ${approvedAt || 'Confirmed'}`,
      `${t('checker.startDateLabel')}: ${startDate} | ${t('checker.lastDateLabel')}: ${lastDate}`,
      `Official Source: ${scheme.officialUrl}`,
      `Application Portal: ${checklist.portalUrl}`,
      '',
      'CHECKLIST ITEMS:',
      ...checklist.items.map(
        (it, i) => `${i + 1}. [${checkedItems[it.id] ? 'x' : ' '}] ${isHi ? it.textHi : it.textEn}`
      ),
      ...(nextSteps.length
        ? ['', 'NEXT STEPS:', ...nextSteps.map((s, i) => `${i + 1}. ${s}`)]
        : []),
      ...(citedLines.length ? ['', 'CITED RULES:', ...citedLines] : []),
      '',
      'Notice: This app never collects Aadhaar, PAN, or bank numbers and never submits applications automatically.',
    ].join('\n');
  };

  const handleCopyChecklist = async (checklist) => {
    if (!checklistApproved) return;
    try {
      await navigator.clipboard.writeText(buildChecklistExportText(checklist));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadChecklist = (checklist) => {
    if (!checklistApproved) return;
    const blob = new Blob([buildChecklistExportText(checklist)], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scheme.slug}-checklist.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrintChecklist = () => {
    if (!checklistApproved) return;
    window.print();
  };

  const displayName = isHi ? scheme.nameHi : scheme.name;
  const displayBenefits = isHi ? scheme.benefitsHi : scheme.benefits;
  const displayDocs = isHi ? scheme.documentsHi : scheme.documents;
  const startDate =
    scheme.startDate && scheme.startDate !== 'Not found'
      ? scheme.startDate
      : 'Not found in official source';
  const lastDate =
    scheme.lastDate && scheme.lastDate !== 'Not found'
      ? scheme.lastDate
      : 'Not found in official source';

  const bannerClass =
    comparison?.mode === 'live_ok'
      ? 'banner-success'
      : comparison?.mode === 'diff_warning' || comparison?.mode === 'fallback'
        ? 'banner-warning'
        : 'banner-info';

  const nextQuestions = evaluationData?.nextQuestions || [];
  const checklist = evaluationData?.checklist;

  const citedRules = evaluationData?.savedEvaluation?.citedRules || [];
  const answeredRuleCount = citedRules.filter((r) => r.outcome !== 'missing').length;
  const totalRuleCount = citedRules.length || 1;
  const ruleProgressPct = Math.round((answeredRuleCount / totalRuleCount) * 100);

  const handleApplySavedProfile = async () => {
    const profile = loadSavedProfile();
    if (Object.keys(profile).length === 0 || submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    clearApproval();
    try {
      const merged = { ...profile, ...answers };
      const res = await evaluateSchemeAnswers(scheme.slug, merged, comparison);
      setAnswers(merged);
      setEvaluationData(res.evaluation);
      const nextQ = res.evaluation?.nextQuestions?.[0] || null;
      setCurrentQuestion(nextQ);
      setAdaptiveDone(
        res.evaluation?.savedEvaluation?.status === 'Not Eligible' || !nextQ
      );
      if (nextQ) {
        setChatLog((prev) => [
          ...prev,
          { role: 'assistant', text: isHi ? nextQ.promptHi : nextQ.promptEn, field: nextQ.field },
        ]);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not apply saved profile.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearSavedProfile = () => {
    clearSavedProfile();
    setSavedProfile({});
  };

  const totalChecklistItems = checklist?.items?.length || 1;
  const checkedCount = (checklist?.items || []).filter((it) => checkedItems[it.id]).length;
  const ocrVerifiedCount = (checklist?.items || []).filter((it) => ocrVerifiedItems[it.id]).length;
  const pendingChecklistCount = Math.max(0, (checklist?.items?.length || 0) - checkedCount);
  const checklistProgressPct = Math.round((checkedCount / totalChecklistItems) * 100);

  const showVerdict =
    Boolean(evaluationData) &&
    (adaptiveDone ||
      (inputMode === 'form' &&
        Object.keys(answers).length > 0 &&
        (nextQuestions.length === 0 ||
          evaluationData.savedEvaluation?.status === 'Not Eligible')));

  return (
    <section className="fade-in">
      <div style={{ marginBottom: '1rem' }}>
        <button type="button" className="btn" onClick={onBack}>
          ← {t('benefitsPage.backToSchemes')}
        </button>
      </div>

      <div className="card scheme-header-with-media">
        <div className="scheme-header-copy">
          <div className="meta-row" style={{ marginBottom: '0.5rem' }}>
            <span className={`badge ${scheme.verified ? 'badge-success' : 'badge-warning'}`}>
              {scheme.verified && scheme.lastVerified
                ? t('schemeCard.verifiedOn', { date: String(scheme.lastVerified).slice(0, 10) })
                : t('schemeCard.unverified')}
            </span>
            {scheme.corpusStatus?.readable && (
              <span className="badge badge-success">
                {isHi ? 'आधिकारिक स्रोत पठनीय' : 'Official Corpus Verified'}
              </span>
            )}
            {isHi && scheme.machineTranslatedHi && (
              <span className="badge badge-muted">{t('schemeCard.machineTranslated')}</span>
            )}
          </div>
          <h2 style={{ margin: '0 0 0.4rem' }}>{displayName}</h2>
          <a href={scheme.officialUrl} target="_blank" rel="noopener noreferrer">
            {t('schemeCard.officialSource')}: {scheme.officialUrl} ↗
          </a>
        </div>
        {getBeneficiaryImage(scheme.category) && (
          <div className="scheme-header-media">
            <img
              src={getBeneficiaryImage(scheme.category).src}
              alt={
                isHi
                  ? getBeneficiaryImage(scheme.category).altHi
                  : getBeneficiaryImage(scheme.category).altEn
              }
            />
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>{t('checker.detailsHeading')}</h3>
        <div className="details-grid">
          <div className="detail-tile">
            <h4>{t('checker.benefitsLabel')}</h4>
            <p style={{ margin: 0 }}>{displayBenefits}</p>
          </div>
          <div className="detail-tile">
            <h4>{t('checker.documentsLabel')}</h4>
            <ul style={{ margin: 0, paddingLeft: '1.15rem' }}>
              {(displayDocs || []).map((doc, idx) => (
                <li key={idx}>{doc}</li>
              ))}
            </ul>
          </div>
          <div className="detail-tile">
            <h4>{t('checker.startDateLabel')}</h4>
            <p style={{ margin: '0 0 0.65rem' }}>{startDate}</p>
            <h4>{t('checker.lastDateLabel')}</h4>
            <p style={{ margin: 0 }}>{lastDate}</p>
          </div>
        </div>
      </div>

      <div className="checker-stepper" aria-label="Progress">
        <div className={`step-pill ${loadingLive ? 'active' : 'done'}`}>
          <span>1</span> {t('checker.steps.liveCheck')}
        </div>
        <div className={`step-pill ${!loadingLive && comparison ? 'done' : ''}`}>
          <span>2</span> {t('checker.steps.ruleReview')}
        </div>
        <div
          className={`step-pill ${
            !loadingLive && evaluationData
              ? adaptiveDone
                ? 'done'
                : 'active'
              : ''
          }`}
        >
          <span>3</span> {t('checker.steps.questions')}
        </div>
        <div className={`step-pill ${checklistApproved ? 'done' : !loadingLive && checklist ? 'active' : ''}`}>
          <span>4</span> {t('checker.steps.checklist')}
        </div>
      </div>

      {loadingLive && (
        <div className="card loader">
          <div className="spinner" aria-hidden="true" />
          <span>{t('checker.checkingLive')}</span>
        </div>
      )}

      {errorMsg && (
        <div className="banner banner-danger" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span>{errorMsg}</span>
          <button type="button" className="btn btn-sm" onClick={() => setRetryCounter((c) => c + 1)}>
            ↻ {t('checker.retryLiveCheck')}
          </button>
        </div>
      )}

      {!loadingLive && comparison && (
        <div className={`banner ${bannerClass}`}>
          <strong>{t('checker.liveCheckHeading')}:</strong>{' '}
          {isHi ? comparison.bannerHi : comparison.bannerEn}{' '}
          <a href={comparison.officialUrl} target="_blank" rel="noopener noreferrer">
            {t('schemeCard.officialSource')} ↗
          </a>
        </div>
      )}

      {!loadingLive && comparison && (comparison.hasChanges || comparison.couldNotCheckCount > 0) && (
        <div className="card fade-in">
          <h3 style={{ marginTop: 0 }}>{t('checker.ruleComparisonHeading')}</h3>
          {(comparison.comparisons || []).map((item, idx) => (
            <div key={`${item.field}-${idx}`} className="comparison-item">
              <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <strong>{item.field}</strong>
                <span
                  className={`badge ${
                    item.status === 'unchanged'
                      ? 'badge-success'
                      : item.status === 'changed' || item.status === 'added'
                        ? 'badge-danger'
                        : 'badge-warning'
                  }`}
                >
                  {item.status === 'unchanged'
                    ? t('checker.statusUnchanged')
                    : item.status === 'changed'
                      ? t('checker.statusChanged')
                      : item.status === 'added'
                        ? t('checker.statusAdded')
                        : t('checker.statusCouldNotCheck')}
                </span>
              </div>
              <div className="comparison-grid">
                <div className="rule-box">
                  <strong>{t('checker.savedRule')}:</strong>
                  <div>{formatRuleText(item.savedRule, isHi)}</div>
                </div>
                <div className="rule-box">
                  <strong>{t('checker.liveRule')}:</strong>
                  <div>
                    {item.liveRule
                      ? formatRuleText(item.liveRule, isHi)
                      : isHi
                        ? item.noteHi
                        : item.noteEn}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loadingLive && evaluationData && (
        <>
          <div className="banner banner-info">🛡️ {t('checker.privacyBanner')}</div>

          <div className="card">
            <div className="meta-row" style={{ justifyContent: 'space-between' }}>
              <h3 style={{ marginTop: 0, marginBottom: '0.25rem' }}>
                {isHi ? 'अनुकूली पात्रता प्रश्नोत्तरी (AI)' : 'Adaptive Eligibility Interview'}
              </h3>
              <div className="meta-row">
                <span className="badge badge-primary">
                  {t('checker.questionsProgress', {
                    answered: answeredRuleCount,
                    total: citedRules.length,
                  })}
                </span>
                <button
                  type="button"
                  className={`chip-btn ${inputMode === 'adaptive' ? 'selected' : ''}`}
                  onClick={() => setInputMode('adaptive')}
                >
                  {isHi ? 'टाइप चैट' : 'Adaptive Chat'}
                </button>
                <button
                  type="button"
                  className={`chip-btn ${inputMode === 'form' ? 'selected' : ''}`}
                  onClick={() => setInputMode('form')}
                >
                  {isHi ? 'त्वरित फ़ॉर्म' : 'Quick Form'}
                </button>
                {Object.keys(savedProfile).length > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleApplySavedProfile}
                      disabled={submitting}
                    >
                      💾 {isHi ? `सहेजी प्रोफ़ाइल लागू करें (${Object.keys(savedProfile).length})` : `Use Saved Profile (${Object.keys(savedProfile).length})`}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleClearSavedProfile}
                      disabled={submitting}
                    >
                      {isHi ? 'प्रोफ़ाइल साफ़ करें' : 'Clear Profile'}
                    </button>
                  </>
                )}
                {Object.keys(answers).length > 0 && (
                  <button type="button" className="btn btn-sm" onClick={handleResetAnswers} disabled={submitting}>
                    {t('checker.resetAnswers')}
                  </button>
                )}
              </div>
            </div>

            <div className="progress-track" aria-hidden="true">
              <div className="progress-fill" style={{ width: `${ruleProgressPct}%` }} />
            </div>

            {Object.keys(answers).length > 0 && (
              <div className="facts-strip">
                <span className="scheme-meta-label">{isHi ? 'एकत्र तथ्य:' : 'Facts captured:'}</span>
                {Object.entries(answers).map(([k, v]) => (
                  <span key={k} className="badge badge-muted">
                    {k}: {String(v)}
                  </span>
                ))}
              </div>
            )}

            {inputMode === 'adaptive' ? (
              <div className="adaptive-chat-box">
                <div className="adaptive-messages">
                  {chatLog.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`chat-bubble ${msg.role === 'user' ? 'chat-user' : 'chat-assistant'}`}
                    >
                      <div className="chat-role">
                        {msg.role === 'user' ? (isHi ? 'आप' : 'You') : isHi ? 'AI एजेंट' : 'Agent'}
                        {msg.aiUsed === true && (
                          <span className="badge badge-primary" style={{ marginLeft: '0.4rem' }}>
                            Gemini
                          </span>
                        )}
                      </div>
                      <div>{msg.text}</div>
                      {msg.unparsedReply && (
                        <div className="chat-hint">
                          {isHi
                            ? 'स्पष्ट उत्तर लिखें या "पता नहीं" चुनें।'
                            : 'Could not extract a clear value. Please clarify or click "I don\'t know".'}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {!adaptiveDone && currentQuestion ? (
                  <div className="adaptive-input-area">
                    {currentQuestion.type === 'boolean' && (
                      <div className="quick-chips-row" style={{ marginBottom: '0.55rem' }}>
                        <button type="button" className="chip-btn" disabled={submitting} onClick={() => handleAdaptiveSubmit('Yes')}>
                          ✓ {t('checker.yes')}
                        </button>
                        <button type="button" className="chip-btn" disabled={submitting} onClick={() => handleAdaptiveSubmit('No')}>
                          ✕ {t('checker.no')}
                        </button>
                        <button type="button" className="chip-btn" disabled={submitting} onClick={() => handleAdaptiveSubmit("I don't know")}>
                          ? {isHi ? 'पता नहीं' : "I don't know"}
                        </button>
                      </div>
                    )}

                    {currentQuestion.type === 'select' && Array.isArray(currentQuestion.options) && (
                      <div className="quick-chips-row" style={{ marginBottom: '0.55rem' }}>
                        {currentQuestion.options.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className="chip-btn"
                            disabled={submitting}
                            onClick={() => handleAdaptiveSubmit(opt.value)}
                          >
                            {isHi ? opt.labelHi : opt.labelEn}
                          </button>
                        ))}
                        <button type="button" className="chip-btn" disabled={submitting} onClick={() => handleAdaptiveSubmit("I don't know")}>
                          ? {isHi ? 'पता नहीं' : "I don't know"}
                        </button>
                      </div>
                    )}

                    {currentQuestion.type === 'number' && (
                      <div className="quick-chips-row" style={{ marginBottom: '0.55rem' }}>
                        <button type="button" className="chip-btn" disabled={submitting} onClick={() => handleAdaptiveSubmit("I don't know")}>
                          ? {isHi ? 'पता नहीं' : "I don't know"}
                        </button>
                      </div>
                    )}

                    <form
                      className="search-bar"
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleAdaptiveSubmit();
                      }}
                    >
                      <input
                        type="text"
                        className="search-input"
                        placeholder={
                          isHi
                            ? 'अपना उत्तर लिखें (जैसे "हाँ", "2.5 लाख", या "पता नहीं")...'
                            : 'Type your answer freely (e.g., "yes", "2.5 lakh", "I am in class 9", or "I don\'t know")...'
                        }
                        value={typedInput}
                        onChange={(e) => setTypedInput(e.target.value)}
                        disabled={submitting}
                      />
                      <button type="submit" className="btn btn-primary" disabled={submitting || !typedInput.trim()}>
                        {submitting ? '...' : isHi ? 'भेजें' : 'Send'}
                      </button>
                    </form>
                  </div>
                ) : (
                  <p style={{ color: 'var(--text-muted)', margin: '0.5rem 0 0' }}>
                    {isHi ? 'प्रश्नोत्तरी पूर्ण हुई। नीचे अंतिम परिणाम और उद्धरण देखें।' : 'Interview complete. Review the verdict and official citations below.'}
                  </p>
                )}
              </div>
            ) : nextQuestions.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>
                {t('checker.allQuestionsAnswered')}
              </p>
            ) : (
              <form onSubmit={handleSubmitAnswers}>
                {nextQuestions.map((q) => (
                  <div key={q.field} className="question-group">
                    <label className="question-label" htmlFor={`q-${q.field}`}>
                      {isHi ? q.promptHi : q.promptEn}
                    </label>

                    {q.type === 'boolean' && (
                      <div className="pill-toggle-row">
                        <button
                          type="button"
                          className={`pill-btn ${draftAnswers[q.field] === true ? 'selected' : ''}`}
                          onClick={() => handleDraftChange(q.field, true)}
                        >
                          ✓ {t('checker.yes')}
                        </button>
                        <button
                          type="button"
                          className={`pill-btn ${draftAnswers[q.field] === false ? 'selected' : ''}`}
                          onClick={() => handleDraftChange(q.field, false)}
                        >
                          ✕ {t('checker.no')}
                        </button>
                        <button
                          type="button"
                          className={`pill-btn ${draftAnswers[q.field] === "I don't know" ? 'selected' : ''}`}
                          onClick={() => handleDraftChange(q.field, "I don't know")}
                        >
                          ? {isHi ? 'पता नहीं' : "I don't know"}
                        </button>
                      </div>
                    )}

                    {q.type === 'select' && (
                      <select
                        id={`q-${q.field}`}
                        className="input-control"
                        value={draftAnswers[q.field] ?? ''}
                        onChange={(e) => handleDraftChange(q.field, e.target.value)}
                      >
                        <option value="">{t('checker.selectOption')}</option>
                        {(q.options || []).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {isHi ? opt.labelHi : opt.labelEn}
                          </option>
                        ))}
                        <option value="I don't know">{isHi ? 'पता नहीं' : "I don't know"}</option>
                      </select>
                    )}

                    {q.type === 'number' && (
                      <input
                        id={`q-${q.field}`}
                        type="text"
                        className="input-control"
                        placeholder={isHi ? 'संख्या लिखें या "पता नहीं"' : 'Enter number or "I don\'t know"'}
                        value={draftAnswers[q.field] ?? ''}
                        onChange={(e) =>
                          handleDraftChange(
                            q.field,
                            e.target.value === ''
                              ? ''
                              : Number.isNaN(Number(e.target.value))
                                ? e.target.value
                                : Number(e.target.value)
                          )
                        }
                      />
                    )}

                    {q.type === 'text' && (
                      <input
                        id={`q-${q.field}`}
                        type="text"
                        className="input-control"
                        value={draftAnswers[q.field] ?? ''}
                        onChange={(e) => handleDraftChange(q.field, e.target.value)}
                      />
                    )}
                  </div>
                ))}

                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {t('checker.submitAnswers')}
                </button>
              </form>
            )}
          </div>

          {!showVerdict && (
            <div className="card fade-in" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              <strong>
                {isHi
                  ? '🔒 पात्रता परिणाम और नियम प्रश्नोत्तरी पूरी होने के बाद दिखाए जाएंगे'
                  : '🔒 Verdict & Official Rule Citations Hidden Until Complete'}
              </strong>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.9rem' }}>
                {isHi
                  ? 'निष्पक्ष जांच के लिए कृपया ऊपर पूछे गए सभी प्रश्नों के उत्तर दें। पूर्ण होते ही परिणाम, उद्धरण और व्यक्तिगत चेकलिस्ट खुल जाएंगे।'
                  : 'Answer the agent’s questions above to reveal your unbiased eligibility verdict, official rule citations, and personalized checklist.'}
              </p>
            </div>
          )}

          {showVerdict && (
            <EvaluationBlock
              title={
                evaluationData.liveEvaluation
                  ? t('checker.savedCheckLabel')
                  : t('checker.verdictHeading')
              }
              evaluation={evaluationData.savedEvaluation}
              isHi={isHi}
              t={t}
              schemeOfficialUrl={scheme.officialUrl}
            />
          )}

          {showVerdict && evaluationData.liveEvaluation && (
            <EvaluationBlock
              title={t('checker.liveCheckLabel')}
              evaluation={evaluationData.liveEvaluation}
              isHi={isHi}
              t={t}
              schemeOfficialUrl={scheme.officialUrl}
            />
          )}

          {showVerdict && (alternatives.length > 0 || agentTrace.length > 0) && (
            <div className="card fade-in">
              {alternatives.length > 0 && (
                <>
                  <h3 style={{ marginTop: 0 }}>
                    {isHi
                      ? 'वैकल्पिक योजनाएं जिनके लिए आप पात्र हो सकते हैं'
                      : 'Alternative Schemes You May Qualify For'}
                  </h3>
                  <p style={{ marginTop: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                    {isHi
                      ? 'आपकी पहले से दी गई जानकारी का उपयोग करके जांचा गया (दोबारा टाइप करने की आवश्यकता नहीं)।'
                      : 'Checked automatically using your already-captured facts — zero re-typing needed.'}
                  </p>
                  <div className="scheme-list" style={{ marginBottom: agentTrace.length ? '1rem' : 0 }}>
                    {alternatives.map((alt) => (
                      <article key={alt.slug} className="card scheme-card">
                        <div>
                          <div className="meta-row" style={{ marginBottom: '0.4rem' }}>
                            <span className="badge badge-primary">{alt.category}</span>
                            <span
                              className={`badge ${
                                alt.status === 'Eligible' ? 'badge-success' : 'badge-warning'
                              }`}
                            >
                              {alt.status}
                            </span>
                          </div>
                          <h4 style={{ margin: '0.2rem 0' }}>{isHi ? alt.nameHi : alt.name}</h4>
                          <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                            {isHi ? alt.benefitsHi : alt.benefits}
                          </p>
                        </div>
                        <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                          <a href={alt.officialUrl} target="_blank" rel="noopener noreferrer">
                            Official Source ↗
                          </a>
                          {onSelectScheme && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                const full = allSchemes.find((s) => s.slug === alt.slug);
                                if (full) onSelectScheme(full);
                              }}
                            >
                              Check This Scheme →
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
              <AgentToolTrace trace={agentTrace} mode={agentMode} isHi={isHi} />
            </div>
          )}

          {showVerdict && checklist && (
            <div className="card">
              <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                <div className="meta-row">
                  <h3 style={{ margin: 0 }}>{t('checker.checklistHeading')}</h3>
                  <span className={`badge ${checklistApproved ? 'badge-success' : 'badge-warning'}`}>
                    {checklistApproved
                      ? isHi
                        ? 'स्वीकृत व अंतिम'
                        : 'Approved & Finalized'
                      : isHi
                        ? 'ड्राफ्ट — स्वीकृति आवश्यक'
                        : 'Draft — Needs Approval'}
                  </span>
                </div>
                <div className="meta-row">
                  <span className="badge badge-primary">
                    {t('checker.checklistProgress', {
                      checked: checkedCount,
                      total: checklist.items.length,
                    })}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!checklistApproved}
                    onClick={() => handleCopyChecklist(checklist)}
                    title={!checklistApproved ? t('checker.portalLockedHint') : ''}
                  >
                    📋 {copied ? t('checker.copiedChecklist') : t('checker.copyChecklist')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!checklistApproved}
                    onClick={() => handleDownloadChecklist(checklist)}
                    title={!checklistApproved ? t('checker.portalLockedHint') : ''}
                  >
                    ⬇️ {isHi ? 'डाउनलोड (.txt)' : 'Download .txt'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!checklistApproved}
                    onClick={handlePrintChecklist}
                    title={!checklistApproved ? t('checker.portalLockedHint') : ''}
                  >
                    🖨️ {isHi ? 'प्रिंट / PDF' : 'Print / PDF'}
                  </button>
                  {onSaveToCloud && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={async () => {
                        setCloudSavedMsg('');
                        try {
                          const ok = await onSaveToCloud({
                            schemeSlug: scheme.slug,
                            schemeName: scheme.name,
                            verdict: evaluationData?.savedEvaluation?.status || 'Cannot Determine',
                            approved: checklistApproved,
                            approvedAt,
                            completedCount: checkedCount,
                            totalCount: checklist.items.length,
                            startDate,
                            lastDate,
                            officialUrl: scheme.officialUrl,
                            portalUrl: checklist.portalUrl,
                            items: checklist.items,
                          });
                          if (ok) {
                            setCloudSavedMsg(isHi ? 'क्लाउड में सहेजा गया ✓' : 'Saved to cloud ✓');
                            setTimeout(() => setCloudSavedMsg(''), 2500);
                          }
                        } catch (err) {
                          setErrorMsg(err.message || 'Could not save checklist to cloud.');
                        }
                      }}
                    >
                      ☁️ {cloudSavedMsg || (user ? (isHi ? 'क्लाउड में सहेजें' : 'Save to Cloud') : (isHi ? 'सहेजने के लिए लॉगिन' : 'Save to Cloud'))}
                    </button>
                  )}
                </div>
              </div>
              <p style={{ color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                {t('checker.checklistSubtitle')}
              </p>

              <div className="checklist-summary-row">
                <span className="badge badge-success">
                  ✓ {checkedCount} {isHi ? 'पूर्ण' : 'Done'}
                </span>
                <span className="badge badge-warning">
                  ◷ {pendingChecklistCount} {isHi ? 'शेष' : 'Pending'}
                </span>
                <span className="badge badge-primary">
                  📄 {ocrVerifiedCount} {isHi ? 'OCR सत्यापित' : 'OCR Verified'}
                </span>
                <span className="badge badge-muted">
                  {checklistProgressPct}% {checklistProgressPct === 100 ? (isHi ? 'तैयार!' : 'Ready!') : (isHi ? 'प्रगति' : 'Complete')}
                </span>
              </div>

              <div className="progress-track" aria-hidden="true">
                <div
                  className={`progress-fill ${checklistProgressPct === 100 ? 'complete' : ''}`}
                  style={{ width: `${checklistProgressPct}%` }}
                />
              </div>

              <div>
                {checklist.items.map((item) => {
                  const canOfferOcr =
                    item.category === 'documents' &&
                    !SENSITIVE_DOC_REGEX.test(`${item.textEn} ${item.textHi}`);
                  const docDisplayName = isHi ? item.textHi : item.textEn;
                  const isDone = Boolean(checkedItems[item.id]);
                  const isOcrVerified = Boolean(ocrVerifiedItems[item.id]);
                  const statusBadge = isOcrVerified
                    ? { cls: 'badge-success', text: isHi ? 'OCR सत्यापित' : 'Verified (OCR)' }
                    : isDone
                      ? { cls: 'badge-success', text: isHi ? 'पूर्ण' : 'Done' }
                      : { cls: 'badge-warning', text: isHi ? 'शेष' : 'Pending' };
                  const catLabels = {
                    eligibility: isHi ? 'पात्रता' : 'Eligibility',
                    verification: isHi ? 'सत्यापन' : 'Verification',
                    timeline: isHi ? 'समयसीमा' : 'Deadline',
                    documents: isHi ? 'दस्तावेज़' : 'Document',
                    safety: isHi ? 'सुरक्षा' : 'Safety',
                  };
                  return (
                    <div key={item.id}>
                      <label
                        className={`checklist-item ${isDone ? 'checked' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={(e) =>
                            setCheckedItems((prev) => ({
                              ...prev,
                              [item.id]: e.target.checked,
                            }))
                          }
                        />
                        <div style={{ flex: 1 }}>
                          <div className="meta-row" style={{ gap: '0.35rem', marginBottom: '0.2rem' }}>
                            <span className={`badge ${statusBadge.cls}`}>
                              {statusBadge.text}
                            </span>
                            {item.category && (
                              <span className="badge badge-muted">
                                {catLabels[item.category] || item.category}
                              </span>
                            )}
                          </div>
                          <span>{docDisplayName}</span>
                          <div className="citation-meta-row" style={{ marginTop: '0.2rem', justifyContent: 'space-between' }}>
                            <div className="meta-row" style={{ gap: '0.35rem' }}>
                              {item.sourceUrl && (/^https?:\/\//.test(item.sourceUrl) ? (
                                <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
                                  {isHi ? 'स्रोत देखें' : 'Source'} ↗
                                </a>
                              ) : (
                                <span>{item.sourceUrl}</span>
                              ))}
                              {item.lastCheckedDate && (
                                <>
                                  <span>•</span>
                                  <span>{item.lastCheckedDate}</span>
                                </>
                              )}
                            </div>
                            {canOfferOcr && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={(e) => {
                                  e.preventDefault();
                                  setActiveOcrItem((prev) => (prev?.id === item.id ? null : item));
                                }}
                              >
                                📄 {t('ocr.buttonLabel')}
                              </button>
                            )}
                          </div>
                        </div>
                      </label>

                      {activeOcrItem?.id === item.id && (
                        <DocumentOcrPanel
                          schemeSlug={scheme.slug}
                          expectedDocument={item.textEn.replace(/^Keep ready for official portal submission:\s*/i, '')}
                          userAnswers={answers}
                          user={user}
                          onRequireAuth={onRequireAuth}
                          onConfirmChecked={() => {
                            setCheckedItems((prev) => ({ ...prev, [item.id]: true }));
                            setOcrVerifiedItems((prev) => ({ ...prev, [item.id]: true }));
                            setActiveOcrItem(null);
                          }}
                          onClose={() => setActiveOcrItem(null)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {(checklist.nextStepsEn?.length > 0 || checklist.nextStepsHi?.length > 0) && (
                <div className="detail-tile" style={{ marginTop: '1rem' }}>
                  <h4>{isHi ? 'अगले कदम' : 'Recommended Next Steps'}</h4>
                  <ol style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}>
                    {(isHi ? checklist.nextStepsHi : checklist.nextStepsEn).map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="approval-box">
                <label className="approval-label">
                  <input
                    type="checkbox"
                    checked={checklistApproved}
                    onChange={(e) => handleApprovalToggle(e.target.checked)}
                  />
                  <span>{t('checker.approveChecklist')}</span>
                </label>
                {approvedAt && (
                  <div style={{ fontSize: '0.82rem', color: 'var(--success)', marginTop: '0.35rem', fontWeight: 600 }}>
                    ✓ {isHi ? 'अंतिम रूप से स्वीकृत:' : 'Finalized by user at:'} {approvedAt}
                  </div>
                )}
              </div>

              <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                {checklistApproved ? (
                  <a
                    href={checklist.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary"
                    style={{ textDecoration: 'none' }}
                  >
                    {t('checker.goToPortal')} ↗
                  </a>
                ) : (
                  <button type="button" className="btn btn-primary" disabled>
                    {t('checker.goToPortal')} ↗
                  </button>
                )}
                {!checklistApproved && (
                  <span style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                    {t('checker.portalLockedHint')}
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
