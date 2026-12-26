import React, { useEffect, useState } from 'react';
import { fetchEvaluationReport } from '../api/client.js';

export default function EvaluationReport({ onBack }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
  const corpus = data?.corpus;

  return (
    <section className="fade-in">
      <div style={{ marginBottom: '1rem' }}>
        <button type="button" className="btn" onClick={onBack}>
          ← Back to Schemes
        </button>
      </div>

      <div className="hero-panel">
        <span className="badge badge-primary">Judge Evaluation Report • Fictional Test Profiles</span>
        <h2>5-Profile Adaptive Eligibility Evaluation</h2>
        <p style={{ marginBottom: 0 }}>
          Automated evaluation using 5 fictional profiles (no real personal data): 3 Eligible
          (Women, Students, Farmers), 1 Not Eligible (early-stop verification), and 1 Cannot
          Determine (&ldquo;I don&apos;t know&rdquo; handling). Expected verdicts remain flagged for
          owner verification against the linked official government pages.
        </p>
      </div>

      {loading && (
        <div className="card loader">
          <div className="spinner" aria-hidden="true" />
          <span>Loading evaluation report...</span>
        </div>
      )}

      {error && !loading && (
        <div className="banner banner-danger">{error}</div>
      )}

      {!loading && evaluation && (
        <>
          <div className="eval-summary-grid">
            <div className="eval-kpi-card">
              <div className="scheme-meta-label">Total Profiles</div>
              <div className="eval-kpi-value">{evaluation.totalProfiles}</div>
            </div>
            <div className="eval-kpi-card">
              <div className="scheme-meta-label">Passed</div>
              <div className="eval-kpi-value" style={{ color: 'var(--success)' }}>
                {evaluation.passedCount}
              </div>
            </div>
            <div className="eval-kpi-card">
              <div className="scheme-meta-label">Failed</div>
              <div className="eval-kpi-value" style={{ color: evaluation.failedCount ? 'var(--danger)' : 'var(--text)' }}>
                {evaluation.failedCount}
              </div>
            </div>
            <div className="eval-kpi-card">
              <div className="scheme-meta-label">Official Corpus Readable</div>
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
                  <span className="badge badge-primary">{p.category}</span>
                  {p.stoppedEarly && (
                    <span className="badge badge-muted">Stopped early</span>
                  )}
                  <span className="badge badge-warning">
                    {p.verifiedAgainstOfficial
                      ? 'Verified against official source'
                      : 'Pending owner verification'}
                  </span>
                </div>
                <a href={p.officialUrl} target="_blank" rel="noopener noreferrer">
                  Verify Official Page ↗
                </a>
              </div>

              <h3 style={{ margin: '0.2rem 0' }}>{p.name} — {p.schemeName}</h3>
              <p style={{ margin: '0.25rem 0 0.75rem', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                {p.scenario}
              </p>

              <div className="details-grid" style={{ marginBottom: '0.85rem' }}>
                <div className="detail-tile">
                  <h4>Expected Result</h4>
                  <strong>{p.expectedResult}</strong>
                  <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {p.expectedNote}
                  </p>
                </div>
                <div className="detail-tile">
                  <h4>Actual Result</h4>
                  <strong>{p.actualResult}</strong>
                  {p.failedRules?.length > 0 && (
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--danger)' }}>
                      Failed rule: {p.failedRules.join('; ')}
                    </p>
                  )}
                  {p.missingInfo?.length > 0 && (
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--warning)' }}>
                      Missing/unknown: {p.missingInfo.join(', ')}
                    </p>
                  )}
                </div>
              </div>

              <div className="detail-tile" style={{ marginBottom: '0.75rem' }}>
                <h4>Questions Asked ({p.questionsAsked?.length || 0})</h4>
                <ol style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.88rem' }}>
                  {(p.questionsAsked || []).map((q, idx) => (
                    <li key={idx}>
                      <strong>{q.field}:</strong> {q.prompt}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="detail-tile">
                <h4>Citations Shown ({p.citationsShown?.length || 0})</h4>
                {(p.citationsShown || []).map((c, idx) => (
                  <div key={idx} className="comparison-item" style={{ marginBottom: '0.5rem' }}>
                    <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                      <strong>{c.field}</strong>
                      <span className="badge badge-muted">{c.outcome}</span>
                    </div>
                    {c.exceptionApplied && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--primary)', marginTop: '0.2rem' }}>
                        Exception applied: {c.exceptionApplied}
                      </div>
                    )}
                    <div className="quote-block">“{c.supportingText}”</div>
                    <div className="citation-meta-row">
                      <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">
                        Official Source ↗
                      </a>
                      <span>•</span>
                      <span>Last checked: {c.lastCheckedDate || 'Not found in official source'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
