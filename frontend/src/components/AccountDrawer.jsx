import React from 'react';

export default function AccountDrawer({
  open,
  user,
  savedChecklists = [],
  savedEvalReports = [],
  onClose,
  onSignOut,
  onOpenChecklistScheme,
  onDeleteChecklist,
  onDeleteEvalReport,
  onOpenEvalReport,
}) {
  if (!open || !user) return null;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Account menu"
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

        {/* 1. Signed-In Account Badge */}
        <div className="drawer-section">
          <span className="badge badge-success">● Signed In</span>
          <div style={{ marginTop: '0.45rem', fontSize: '0.86rem' }}>
            <strong>{user.name}</strong>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{user.email}</div>
          </div>
        </div>

        {/* 2. Saved Checklists (empty until user explores/saves a scheme) */}
        <div className="drawer-section">
          <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.45rem' }}>
            <strong style={{ fontSize: '0.9rem' }}>Saved Checklists</strong>
            {savedChecklists.length > 0 && (
              <span className="badge badge-muted">{savedChecklists.length}</span>
            )}
          </div>
          {savedChecklists.length > 0 && (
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

        {/* 3. Past Eval Reports (empty until user saves a report) */}
        <div className="drawer-section">
          <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.45rem' }}>
            <strong style={{ fontSize: '0.9rem' }}>Past Eval Reports</strong>
            {savedEvalReports.length > 0 && (
              <span className="badge badge-muted">{savedEvalReports.length}</span>
            )}
          </div>
          {savedEvalReports.length > 0 && (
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
                      View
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

        {/* 4. Sign Out */}
        <div className="drawer-section" style={{ borderBottom: 'none' }}>
          <button type="button" className="btn" style={{ width: '100%' }} onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </aside>
    </div>
  );
}
