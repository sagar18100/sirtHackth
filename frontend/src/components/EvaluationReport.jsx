import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchEvaluationReport } from '../api/client.js';

export default function EvaluationReport({ user = null, onSaveToCloud, onBack }) {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveMsg, setSaveMsg] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchEvaluationReport()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load evaluation report.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const evaluation = data?.evaluation;
  const liveEvaluation = data?.liveEvaluation;
  const corpus = data?.corpus;

  return (
    <section className="fade-in">
      <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '1rem' }}>
        <button type="button" className="btn" onClick={onBack}>
          ← {t('evalReport.back')}
        </button>
        {onSaveToCloud && evaluation && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={async () => {
              setSaveMsg('');
              try {
                const ok = await onSaveToCloud({
                  title: `Eval Snapshot (${new Date().toLocaleDateString()})`,
                  mode: evaluation.mode,
                  totalProfiles: evaluation.totalProfiles,
                  passedCount: evaluation.passedCount,
                  failedCount: evaluation.failedCount,
                  livePassedCount: liveEvaluation?.passedCount ?? null,
                  snapshot: { generatedAt: evaluation.generatedAt, model: liveEvaluation?.model || null },
                });
                if (ok) {
                  setSaveMsg('Saved to cloud ✓');
                  setTimeout(() => setSaveMsg(''), 2500);
                }
              } catch (err) {
                setError(err.message || 'Could not save report.');
              }
            }}
          >
            ☁️ {saveMsg || (user ? 'Save Report to Cloud' : 'Save Report to Cloud')}
          </button>
        )}
      </div>

      <div className="hero-panel">
        <span className="badge badge-primary">{t('evalReport.badge')}</span>
        <h2>{t('evalReport.title')}</h2>
        <p style={{ marginBottom: 0 }}>{t('evalReport.subtitle')}</p>
      </div>

      {loading && (
        <div className="card loader">
          <div className="spinner" aria-hidden="true" />
          <span>{t('evalReport.loading')}</span>
        </div>
      )}

      {error && !loading && (
        <div className="banner banner-danger">{error}</div>
      )}

      {!loading && evaluation && (
        <>
          <div className="eval-summary-grid">
            <div className="eval-kpi-card">
              <div className="scheme-meta-label">{t('evalReport.totalProfiles')}</div>
              <div className="eval-kpi-value">{evaluation.totalProfiles}</div>
            </div>
            <div className="eval-kpi-card">
              <div className="scheme-meta-label">{t('evalReport.passed')}</div>
              <div className="eval-kpi-value" style={{ color: 'var(--success)' }}>
                {evaluation.passedCount}
              </div>
            </div>
            <div className="eval-kpi-card">
              <div className="scheme-meta-label">{t('evalReport.failed')}</div>
              <div className="eval-kpi-value" style={{ color: evaluation.failedCount ? 'var(--danger)' : 'var(--text)' }}>
                {evaluation.failedCount}
              </div>
            </div>
            <div className="eval-kpi-card">
              <div className="scheme-meta-label">{t('evalReport.corpusReadable')}</div>
              <div className="eval-kpi-value">
                {corpus ? `${corpus.readableCount}/${corpus.totalSchemes}` : '—'}
              </div>
            </div>
          </div>

          {(evaluation.profiles || []).map((p) => (
            <article key={p.id} className="card">
              <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <div className="meta-row">
                  <span className={`badge ${p.pass ? 'badge-success' : 'badge-danger'}`}>
                    {p.pass ? 'PASS' : 'FAIL'}
                  </span>
                  <span className="badge badge-primary">
                    {t(`categories.${p.category}.title`)}
                  </span>
                  {p.stoppedEarly && (
                    <span className="badge badge-muted">{t('evalReport.stoppedEarly')}</span>
                  )}
                  <span className="badge badge-warning">
                    {p.verifiedAgainstOfficial
                      ? t('evalReport.verifiedOfficial')
                      : t('evalReport.pendingVerification')}
                  </span>
                </div>
                <a href={p.officialUrl} target="_blank" rel="noopener noreferrer">
                  {t('evalReport.verifyLink')}
                </a>
              </div>

              <h3 style={{ margin: '0.2rem 0' }}>{p.name} — {p.schemeName}</h3>
              <p style={{ margin: '0.25rem 0 0.75rem', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                {p.scenario}
              </p>

              <div className="details-grid" style={{ marginBottom: '0.85rem' }}>
                <div className="detail-tile">
                  <h4>{t('evalReport.expectedResult')}</h4>
                  <strong>{p.expectedResult}</strong>
                  <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {p.expectedNote}
                  </p>
                </div>
                <div className="detail-tile">
                  <h4>{t('evalReport.actualResult')}</h4>
                  <strong>{p.actualResult}</strong>
                  {p.failedRules?.length > 0 && (
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--danger)' }}>
                      {t('evalReport.failedRule')} {p.failedRules.join('; ')}
                    </p>
                  )}
                  {p.missingInfo?.length > 0 && (
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--warning)' }}>
                      {t('evalReport.missingInfo')} {p.missingInfo.join(', ')}
                    </p>
                  )}
                </div>
              </div>

              <div className="detail-tile" style={{ marginBottom: '0.75rem' }}>
                <h4>{t('evalReport.questionsAsked', { count: p.questionsAsked?.length || 0 })}</h4>
                <ol style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.88rem' }}>
                  {(p.questionsAsked || []).map((q, idx) => (
                    <li key={idx}>
                      <strong>{q.field}:</strong> {q.prompt}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="detail-tile">
                <h4>{t('evalReport.citationsShown', { count: p.citationsShown?.length || 0 })}</h4>
                {(p.citationsShown || []).map((c, idx) => (
                  <div key={idx} className="comparison-item" style={{ marginBottom: '0.5rem' }}>
                    <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                      <strong>{c.field}</strong>
                      <span className="badge badge-muted">{c.outcome}</span>
                    </div>
                    {c.exceptionApplied && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--primary)', marginTop: '0.2rem' }}>
                        {t('evalReport.exceptionApplied')} {c.exceptionApplied}
                      </div>
                    )}
                    <div className="quote-block">“{c.supportingText}”</div>
                    <div className="citation-meta-row">
                      <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">
                        {t('evalReport.officialSource')}
                      </a>
                      <span>•</span>
                      <span>
                        {t('evalReport.lastChecked')}{' '}
                        {c.lastCheckedDate || 'Not found in official source'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}

          {liveEvaluation && (
            <section className="card fade-in">
              <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.65rem' }}>
                <div>
                  <span className="badge badge-primary">
                    {liveEvaluation.mode === 'live_gemini_tool_calling'
                      ? t('agentTrace.geminiMode')
                      : t('agentTrace.fallbackMode')}
                  </span>
                  <h3 style={{ margin: '0.35rem 0 0' }}>
                    {t('evalReport.liveTitle')}
                  </h3>
                </div>
                <span className="badge badge-success">
                  {liveEvaluation.passedCount}/{liveEvaluation.totalProfiles} PASS • {liveEvaluation.avgLatencyMs}ms avg
                </span>
              </div>
              <div className="details-grid">
                {(liveEvaluation.profiles || []).map((lp) => (
                  <div key={lp.id} className="detail-tile">
                    <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                      <strong>{lp.name}</strong>
                      <span className={`badge ${lp.pass ? 'badge-success' : 'badge-danger'}`}>
                        {lp.pass ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                      {lp.actualResult} • {lp.latencyMs}ms • {lp.toolCalls?.length || 0} tools
                    </div>
                    {lp.alternativesSuggested?.length > 0 && (
                      <div style={{ fontSize: '0.78rem', marginTop: '0.25rem', color: 'var(--primary)' }}>
                        Alternatives: {lp.alternativesSuggested.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </section>
  );
}
