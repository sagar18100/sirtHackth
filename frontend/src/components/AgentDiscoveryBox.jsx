import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { runAgentOrchestrator } from '../api/client.js';
import AgentToolTrace from './AgentToolTrace.jsx';

const SAMPLE_PROMPTS = [
  'I am a class 9 SC student at a govt school with 2 lakh family income',
  'I am a farmer with 1.5 hectare land looking for pension or support',
  'Woman entrepreneur starting a new greenfield business loan',
];

export default function AgentDiscoveryBox({ schemes = [], onSelectScheme }) {
  const { i18n } = useTranslation();
  const isHi = i18n.language === 'hi';

  const [query, setQuery] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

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
          <span className="badge badge-primary">AI Orchestrator • Tool Calling</span>
          <h3 style={{ margin: 0 }}>
            {isHi ? 'AI एजेंट से अपनी उपयुक्त योजना खोजें' : 'Ask the AI Agent to Find Schemes for You'}
          </h3>
        </div>
        {result && (
          <button type="button" className="btn btn-sm" onClick={() => setResult(null)}>
            {isHi ? 'साफ़ करें' : 'Clear'}
          </button>
        )}
      </div>

      <p style={{ margin: '0 0 0.75rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
        {isHi
          ? 'अपनी स्थिति एक वाक्य में लिखें—एजेंट टूल कॉल कर योजनाएं खोजेगा, नियमों की जांच करेगा और ट्रेस दिखाएगा।'
          : 'Describe your situation once. The agent calls read-only tools to match schemes, evaluate official rules, and show its live reasoning trace.'}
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
          placeholder={
            isHi
              ? 'जैसे: मैं कक्षा 9 का SC छात्र हूँ, पारिवारिक आय 2 लाख...'
              : 'e.g., I am a class 9 SC student with 2 lakh annual family income...'
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={running}
        />
        <button type="submit" className="btn btn-primary" disabled={running || !query.trim()}>
          {running ? (isHi ? 'चल रहा है...' : 'Running Agent...') : isHi ? 'एजेंट चलाएं' : 'Run Agent'}
        </button>
      </form>

      <div className="quick-chips-row" style={{ marginTop: '0.6rem' }}>
        {SAMPLE_PROMPTS.map((sample) => (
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
            <strong>{isHi ? 'एजेंट सारांश:' : 'Agent Summary:'}</strong> {result.message}
          </div>

          <AgentToolTrace trace={result.toolTrace} mode={result.mode} isHi={isHi} />

          {result.matches?.length > 0 && (
            <div className="scheme-list" style={{ marginTop: '0.9rem' }}>
              {result.matches.map((m) => (
                <article key={m.slug} className="card scheme-card">
                  <div>
                    <div className="meta-row" style={{ marginBottom: '0.4rem' }}>
                      <span className="badge badge-primary">{m.category}</span>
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
                        {m.passedRules}/{m.totalRules} rules met
                      </span>
                    </div>
                    <h4 style={{ margin: '0.2rem 0' }}>{isHi ? m.nameHi : m.name}</h4>
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      {isHi ? m.benefitsHi : m.benefits}
                    </p>
                  </div>
                  <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                    <a href={m.officialUrl} target="_blank" rel="noopener noreferrer">
                      Official Source ↗
                    </a>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openSchemeBySlug(m.slug)}
                    >
                      Check Eligibility & Plan →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
