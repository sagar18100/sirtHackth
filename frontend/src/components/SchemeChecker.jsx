import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkSchemeLive, evaluateSchemeAnswers } from '../api/client.js';

function formatRuleText(rule, isHi) {
  if (!rule) return '—';
  const label = isHi ? rule.labelHi || rule.labelEn || rule.field : rule.labelEn || rule.field;
  return `${label} (${rule.field} ${rule.operator} ${JSON.stringify(rule.value)})`;
}

function EvaluationBlock({ title, evaluation, isHi, t }) {
  if (!evaluation) return null;

  const badgeClass =
    evaluation.status === 'Eligible'
      ? 'badge-success'
      : evaluation.status === 'Not eligible'
        ? 'badge-danger'
        : 'badge-warning';

  const statusText =
    evaluation.status === 'Eligible'
      ? t('checker.verdictEligible')
      : evaluation.status === 'Not eligible'
        ? t('checker.verdictNotEligible')
        : t('checker.verdictNeedMoreInfo');

  const reasons = isHi ? evaluation.reasonsHi : evaluation.reasonsEn;

  return (
    <div className="card fade-in">
      <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.75rem' }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <span className={`badge ${badgeClass}`} style={{ fontSize: '0.9rem', padding: '0.35rem 0.8rem' }}>
          {statusText}
        </span>
      </div>

      <h4>{t('checker.reasonsHeading')}</h4>
      <ul>
        {(reasons || []).map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>

      <h4>{t('checker.citedRulesHeading')}</h4>
      {(evaluation.citedRules || []).map((cr, idx) => (
        <div key={`${cr.field}-${idx}`} className="comparison-item">
          <div className="meta-row" style={{ justifyContent: 'space-between' }}>
            <strong>{isHi ? cr.labelHi || cr.labelEn : cr.labelEn || cr.field}</strong>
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
          <div className="quote-block">
            <span style={{ fontStyle: 'normal', fontWeight: 600 }}>
              {t('checker.quoteLabel')}{' '}
            </span>
            “{cr.quote}”
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SchemeChecker({ scheme, onBack }) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language === 'hi';

  const [loadingLive, setLoadingLive] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [comparison, setComparison] = useState(null);
  const [evaluationData, setEvaluationData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [draftAnswers, setDraftAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [checkedItems, setCheckedItems] = useState({});
  const [checklistApproved, setChecklistApproved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [retryCounter, setRetryCounter] = useState(0);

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
    setDraftAnswers({});
    setCheckedItems({});
    setChecklistApproved(false);
    setCopied(false);

    checkSchemeLive(scheme.slug, {})
      .then((res) => {
        if (!active) return;
        setComparison(res.comparison);
        setEvaluationData(res.evaluation);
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

  const handleDraftChange = (field, val) => {
    setDraftAnswers((prev) => ({ ...prev, [field]: val }));
  };

  const handleSubmitAnswers = async (e) => {
    e.preventDefault();
    const merged = { ...answers, ...draftAnswers };
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await evaluateSchemeAnswers(scheme.slug, merged, comparison);
      setAnswers(merged);
      setDraftAnswers({});
      setEvaluationData(res.evaluation);
      setChecklistApproved(false);
    } catch (err) {
      setErrorMsg(err.message || 'Evaluation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAnswers = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await evaluateSchemeAnswers(scheme.slug, {}, comparison);
      setAnswers({});
      setDraftAnswers({});
      setEvaluationData(res.evaluation);
      setChecklistApproved(false);
    } catch (err) {
      setErrorMsg(err.message || 'Reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyChecklist = async (checklist) => {
    const lines = [
      `${isHi ? scheme.nameHi : scheme.name}`,
      `${t('checker.startDateLabel')}: ${startDate} | ${t('checker.lastDateLabel')}: ${lastDate}`,
      '',
      ...checklist.items.map((it, i) => `${i + 1}. ${isHi ? it.textHi : it.textEn}`),
      '',
      `${t('schemeCard.officialSource')}: ${scheme.officialUrl}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const displayName = isHi ? scheme.nameHi : scheme.name;
  const displayBenefits = isHi ? scheme.benefitsHi : scheme.benefits;
  const displayDocs = isHi ? scheme.documentsHi : scheme.documents;
  const startDate =
    scheme.startDate && scheme.startDate !== 'Not found'
      ? scheme.startDate
      : t('checker.notFound');
  const lastDate =
    scheme.lastDate && scheme.lastDate !== 'Not found'
      ? scheme.lastDate
      : t('checker.notFound');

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

  const totalChecklistItems = checklist?.items?.length || 1;
  const checkedCount = (checklist?.items || []).filter((it) => checkedItems[it.id]).length;
  const checklistProgressPct = Math.round((checkedCount / totalChecklistItems) * 100);

  return (
    <section className="fade-in">
      <div style={{ marginBottom: '1rem' }}>
        <button type="button" className="btn" onClick={onBack}>
          ← {t('benefitsPage.backToSchemes')}
        </button>
      </div>

      <div className="card">
        <div className="meta-row" style={{ marginBottom: '0.5rem' }}>
          <span className={`badge ${scheme.verified ? 'badge-success' : 'badge-warning'}`}>
            {scheme.verified && scheme.lastVerified
              ? t('schemeCard.verifiedOn', { date: String(scheme.lastVerified).slice(0, 10) })
              : t('schemeCard.unverified')}
          </span>
          {isHi && scheme.machineTranslatedHi && (
            <span className="badge badge-muted">{t('schemeCard.machineTranslated')}</span>
          )}
        </div>
        <h2 style={{ margin: '0 0 0.4rem' }}>{displayName}</h2>
        <a href={scheme.officialUrl} target="_blank" rel="noopener noreferrer">
          {t('schemeCard.officialSource')}: {scheme.officialUrl} ↗
        </a>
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
              ? nextQuestions.length === 0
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
              <h3 style={{ marginTop: 0, marginBottom: '0.25rem' }}>{t('checker.questionsHeading')}</h3>
              <div className="meta-row">
                <span className="badge badge-primary">
                  {t('checker.questionsProgress', {
                    answered: answeredRuleCount,
                    total: citedRules.length,
                  })}
                </span>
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

            {nextQuestions.length === 0 ? (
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
                      </select>
                    )}

                    {q.type === 'number' && (
                      <input
                        id={`q-${q.field}`}
                        type="number"
                        step="any"
                        className="input-control"
                        placeholder={t('checker.enterNumber')}
                        value={draftAnswers[q.field] ?? ''}
                        onChange={(e) =>
                          handleDraftChange(
                            q.field,
                            e.target.value === '' ? '' : Number(e.target.value)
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

          <EvaluationBlock
            title={
              evaluationData.liveEvaluation
                ? t('checker.savedCheckLabel')
                : t('checker.verdictHeading')
            }
            evaluation={evaluationData.savedEvaluation}
            isHi={isHi}
            t={t}
          />

          {evaluationData.liveEvaluation && (
            <EvaluationBlock
              title={t('checker.liveCheckLabel')}
              evaluation={evaluationData.liveEvaluation}
              isHi={isHi}
              t={t}
            />
          )}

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

          {checklist && (
            <div className="card">
              <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                <h3 style={{ marginTop: 0, marginBottom: '0.25rem' }}>
                  {t('checker.checklistHeading')}
                </h3>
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
                    onClick={() => handleCopyChecklist(checklist)}
                  >
                    📋 {copied ? t('checker.copiedChecklist') : t('checker.copyChecklist')}
                  </button>
                </div>
              </div>
              <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                {t('checker.checklistSubtitle')}
              </p>

              <div className="progress-track" aria-hidden="true">
                <div className="progress-fill" style={{ width: `${checklistProgressPct}%` }} />
              </div>

              <div>
                {checklist.items.map((item) => (
                  <label
                    key={item.id}
                    className={`checklist-item ${checkedItems[item.id] ? 'checked' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checkedItems[item.id])}
                      onChange={(e) =>
                        setCheckedItems((prev) => ({
                          ...prev,
                          [item.id]: e.target.checked,
                        }))
                      }
                    />
                    <span>{isHi ? item.textHi : item.textEn}</span>
                  </label>
                ))}
              </div>

              <div className="approval-box">
                <label className="approval-label">
                  <input
                    type="checkbox"
                    checked={checklistApproved}
                    onChange={(e) => setChecklistApproved(e.target.checked)}
                  />
                  <span>{t('checker.approveChecklist')}</span>
                </label>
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
