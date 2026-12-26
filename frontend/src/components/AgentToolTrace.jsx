import React, { useState } from 'react';

export default function AgentToolTrace({ trace = [], mode = 'deterministic_tool_chain', isHi = false }) {
  const [open, setOpen] = useState(true);

  if (!Array.isArray(trace) || trace.length === 0) return null;

  const modeLabel =
    mode === 'gemini_tool_calling'
      ? 'Gemini Tool-Calling'
      : 'Deterministic Tool Chain (fallback)';

  return (
    <div className="agent-trace-box">
      <div className="meta-row" style={{ justifyContent: 'space-between' }}>
        <div className="meta-row">
          <strong style={{ fontSize: '0.86rem' }}>
            {isHi ? 'एजेंट टूल ट्रेस' : 'Agent Tool Trace'} ({trace.length})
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
          {open ? (isHi ? 'छुपाएं' : 'Hide') : isHi ? 'दिखाएं' : 'Show'}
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
