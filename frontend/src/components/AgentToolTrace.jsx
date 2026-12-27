import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

export default function AgentToolTrace({ trace = [], mode = 'deterministic_tool_chain' }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);

  if (!Array.isArray(trace) || trace.length === 0) return null;

  const modeLabel =
    mode === 'gemini_tool_calling'
      ? t('agentTrace.geminiMode')
      : t('agentTrace.fallbackMode');

  return (
    <div className="agent-trace-box">
      <div className="meta-row" style={{ justifyContent: 'space-between' }}>
        <div className="meta-row">
          <strong style={{ fontSize: '0.86rem' }}>
            {t('agentTrace.title')} ({trace.length})
          </strong>
          <span className={`badge ${mode === 'gemini_tool_calling' ? 'badge-primary' : 'badge-muted'}`}>
            {modeLabel}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? t('agentTrace.hide') : t('agentTrace.show')}
        </button>
      </div>

      {open && (
        <ol className="agent-trace-list">
          {trace.map((item) => (
            <li key={`${item.step}-${item.tool}`} className="agent-trace-item">
              <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                <code className="agent-tool-name">{item.tool}</code>
                <span className="citation-meta-row" style={{ marginTop: 0 }}>
                  <span className={`badge ${item.status === 'ok' ? 'badge-success' : 'badge-danger'}`}>
                    {item.status}
                  </span>
                  <span>{item.durationMs}ms</span>
                </span>
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                {item.summary}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
