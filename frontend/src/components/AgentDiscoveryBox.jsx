import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { runAgentOrchestrator } from '../api/client.js';
import AgentToolTrace from './AgentToolTrace.jsx';
import { getBeneficiaryImage } from '../utils/beneficiaryImages.js';

export default function AgentDiscoveryBox({ schemes = [], onSelectScheme }) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language === 'hi';

  const [query, setQuery] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const rawSamples = t('agentDiscovery.samples', { returnObjects: true });
  const samplePrompts = Array.isArray(rawSamples) ? rawSamples : [];

  const handleRun = async (explicitQuery = null) => {
    const q = (explicitQuery ?? query).trim();
    if (!q || running) return;
    setQuery(q);
    setRunning(true);
    setError('');
    try {
      const res = await runAgentOrchestrator({
        query: q,
        preferredLanguage: isHi ? 'hi' : 'en',
      });
      setResult(res);
    } catch (err) {
      setError(err.message || 'Agent request failed.');
    } finally {
      setRunning(false);
    }
  };

  const openSchemeBySlug = (slug) => {
    const found = schemes.find((s) => s.slug === slug);
    if (found) onSelectScheme(found);
  };

  return (
    <section id="agent-discovery-section" className="card fade-in">
      <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.45rem' }}>
        <div className="meta-row">
          <span className="badge badge-primary">{t('agentDiscovery.badge')}</span>
          <h3 style={{ margin: 0 }}>{t('agentDiscovery.title')}</h3>
        </div>
        {result && (
          <button type="button" className="btn btn-sm" onClick={() => setResult(null)}>
            {t('agentDiscovery.clear')}
          </button>
        )}
      </div>

      <p style={{ margin: '0 0 0.75rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
        {t('agentDiscovery.subtitle')}
      </p>

      <form
        className="search-bar"
        onSubmit={(e) => {
          e.preventDefault();
          handleRun();
        }}
      >
        <input
          type="text"
          className="search-input"
          placeholder={t('agentDiscovery.placeholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={running}
        />
        <button type="submit" className="btn btn-primary" disabled={running || !query.trim()}>
          {running ? t('agentDiscovery.running') : t('agentDiscovery.runBtn')}
        </button>
      </form>

      <div className="quick-chips-row" style={{ marginTop: '0.6rem' }}>
        {samplePrompts.map((sample) => (
          <button
            key={sample}
            type="button"
            className="chip-btn"
            disabled={running}
            onClick={() => handleRun(sample)}
          >
            {sample}
          </button>
        ))}
      </div>

      {error && (
        <div className="banner banner-danger" style={{ marginTop: '0.75rem' }}>
          {error}
        </div>
      )}

      {result && (
        <div style={{ marginTop: '1rem' }}>
          <div className="banner banner-info" style={{ marginBottom: '0.75rem' }}>
            <strong>{t('agentDiscovery.summaryLabel')}</strong> {result.message}
          </div>

          <AgentToolTrace trace={result.toolTrace} mode={result.mode} />

          {result.matches?.length > 0 && (
            <div className="scheme-list" style={{ marginTop: '0.9rem' }}>
              {result.matches.map((m) => {
                const matchImg = getBeneficiaryImage(m.category);
                return (
                <article key={m.slug} className="card scheme-card scheme-card-with-media">
                  {matchImg && (
                    <div className="scheme-card-media">
                      <img
                        src={matchImg.src}
                        alt={isHi ? matchImg.altHi : matchImg.altEn}
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="scheme-card-body">
                  <div>
                    <div className="meta-row" style={{ marginBottom: '0.4rem' }}>
                      <span className="badge badge-primary">
                        {t(`categories.${m.category}.title`)}
                      </span>
                      <span
                        className={`badge ${
                          m.status === 'Eligible'
                            ? 'badge-success'
                            : m.status === 'Not Eligible'
                              ? 'badge-danger'
                              : 'badge-warning'
                        }`}
                      >
                        {m.status}
                      </span>
                      <span className="badge badge-muted">
                        {t('agentDiscovery.rulesMet', {
                          passed: m.passedRules,
                          total: m.totalRules,
                        })}
                      </span>
                    </div>
                    <h4 style={{ margin: '0.2rem 0' }}>{isHi ? m.nameHi : m.name}</h4>
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      {isHi ? m.benefitsHi : m.benefits}
                    </p>
                  </div>
                  <div className="meta-row" style={{ justifyContent: 'space-between', marginTop: '0.75rem' }}>
                    <a href={m.officialUrl} target="_blank" rel="noopener noreferrer">
                      {t('evalReport.officialSource')}
                    </a>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openSchemeBySlug(m.slug)}
                    >
                      {t('agentDiscovery.checkBtn')}
                    </button>
                  </div>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
