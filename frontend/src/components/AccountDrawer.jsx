import React from 'react';

export default function AccountDrawer({
  open,
  user,
  savedChecklists = [],
  savedEvalReports = [],
  onClose,
  onOpenAuth,
  onSignOut,
  onOpenChecklistScheme,
  onDeleteChecklist,
  onDeleteEvalReport,
  onOpenEvalReport,
}) {
  if (!open) return null;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Account and saved items menu"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="account-drawer fade-in">
        <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.9rem' }}>
          <h3 style={{ margin: 0 }}>Menu</h3>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close menu">
            ✕
          </button>
        </div>

        {/* 1. Mode badge / status */}
        <div className="drawer-section">
          <div className="meta-row" style={{ justifyContent: 'space-between' }}>
            <span className={`badge ${user ? 'badge-success' : 'badge-warning'}`}>
              {user ? '● Signed In' : '○ Guest Mode'}
            </span>
          </div>
          {user ? (
            <div style={{ marginTop: '0.45rem', fontSize: '0.86rem' }}>
              <strong>{user.name}</strong>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{user.email}</div>
            </div>
          ) : (
            <p style={{ margin: '0.45rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Eligibility checks and OCR pre-checks work in Guest Mode with local/session-only state. Sign in to save to the cloud.
            </p>
          )}
        </div>

        {/* 2. Saved Checklists */}
        <div className="drawer-section">
          <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.45rem' }}>
            <strong style={{ fontSize: '0.9rem' }}>Saved Checklists</strong>
            <span className="badge badge-muted">{user ? savedChecklists.length : 'Locked'}</span>
          </div>
          {!user ? (
            <button
              type="button"
              className="btn btn-sm"
              style={{ width: '100%' }}
              onClick={() => onOpenAuth('signin', 'Sign in to view and sync your cloud-saved checklists. Guest drafts stay local.')}
            >
              Sign In to View Cloud Checklists
            </button>
          ) : savedChecklists.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              No cloud-saved checklists yet. Use &ldquo;Save to Cloud&rdquo; inside any scheme checklist.
            </p>
          ) : (
            <div className="drawer-list">
              {savedChecklists.map((c) => (
                <div key={c._id} className="drawer-list-item">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{c.schemeName}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {c.verdict} • {c.completedCount}/{c.totalCount} done
                    </div>
                  </div>
                  <div className="meta-row" style={{ gap: '0.3rem', marginTop: '0.35rem' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onOpenChecklistScheme(c.schemeSlug)}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onDeleteChecklist(c._id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Past Eval Reports */}
        <div className="drawer-section">
          <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.45rem' }}>
            <strong style={{ fontSize: '0.9rem' }}>Past Eval Reports</strong>
            <span className="badge badge-muted">{user ? savedEvalReports.length : 'Locked'}</span>
          </div>
          {!user ? (
            <button
              type="button"
              className="btn btn-sm"
              style={{ width: '100%' }}
              onClick={() => onOpenAuth('signin', 'Sign in to access past cloud-saved evaluation reports.')}
            >
              Sign In to View Past Reports
            </button>
          ) : savedEvalReports.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              No saved reports yet. Open Eval Report and click &ldquo;Save Report to Cloud&rdquo;.
            </p>
          ) : (
            <div className="drawer-list">
              {savedEvalReports.map((r) => (
                <div key={r._id} className="drawer-list-item">
                  <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{r.title}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {r.passedCount}/{r.totalProfiles} pass
                    {r.livePassedCount !== null && r.livePassedCount !== undefined
                      ? ` • Live: ${r.livePassedCount}/${r.totalProfiles}`
                      : ''}
                  </div>
                  <div className="meta-row" style={{ gap: '0.3rem', marginTop: '0.35rem' }}>
                    <button type="button" className="btn btn-sm" onClick={onOpenEvalReport}>
                      View Eval Page
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => onDeleteEvalReport(r._id)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Account actions */}
        <div className="drawer-section" style={{ borderBottom: 'none' }}>
          <strong style={{ fontSize: '0.9rem', display: 'block', marginBottom: '0.5rem' }}>
            Account
          </strong>
          {user ? (
            <button type="button" className="btn" style={{ width: '100%' }} onClick={onSignOut}>
              Sign Out
            </button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => onOpenAuth('signin')}
              >
                Sign In
              </button>
              <button
                type="button"
                className="btn"
                style={{ width: '100%' }}
                onClick={() => onOpenAuth('signup')}
              >
                Sign Up
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ width: '100%' }}
                onClick={() => onOpenAuth('forgot')}
              >
                Forgot Password
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
