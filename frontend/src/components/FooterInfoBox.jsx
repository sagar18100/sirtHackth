import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

const STORAGE_KEY = 'scheme_agent_owner_info';

function loadSavedOwnerInfo() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function FooterInfoBox() {
  const { t } = useTranslation();
  const [savedInfo, setSavedInfo] = useState(loadSavedOwnerInfo);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => ({
    name: savedInfo?.name || '',
    role: savedInfo?.role || '',
    contact: savedInfo?.contact || '',
    note: savedInfo?.note || '',
  }));

  const handleOpenEdit = () => {
    setDraft({
      name: savedInfo?.name || '',
      role: savedInfo?.role || '',
      contact: savedInfo?.contact || '',
      note: savedInfo?.note || '',
    });
    setEditing(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    const cleaned = {
      name: draft.name.trim(),
      role: draft.role.trim(),
      contact: draft.contact.trim(),
      note: draft.note.trim(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    setSavedInfo(cleaned);
    setEditing(false);
  };

  const displayName = savedInfo?.name || t('footerInfo.defaultOwnerName');
  const displayRole = savedInfo?.role || t('footerInfo.defaultRole');
  const displayContact = savedInfo?.contact || t('footerInfo.defaultContact');
  const displayNote = savedInfo?.note || t('footerInfo.defaultNote');

  const aboutTitle = t('footerInfo.aboutTitle');
  const aboutBody = t('footerInfo.aboutBody');
  const safetyTitle = t('footerInfo.safetyTitle');
  const safetyBody = t('footerInfo.safetyBody');
  const ownerTitle = t('footerInfo.ownerTitle');
  const hasAbout = Boolean(aboutTitle || aboutBody);
  const hasSafety = Boolean(safetyTitle || safetyBody);
  const hasOwner = Boolean(ownerTitle || displayName || displayRole || displayContact || displayNote || editing);

  return (
    <footer className="footer-info-wrapper">
      <div className="footer-info-box">
        <div className="footer-info-header" style={{ marginBottom: hasAbout || hasSafety || hasOwner ? undefined : 0 }}>
          <span className="badge badge-primary">ℹ️ {t('footerInfo.badge')}</span>
          {!editing && (
            <button type="button" className="btn btn-sm" onClick={handleOpenEdit}>
              ✏️ {t('footerInfo.editBtn')}
            </button>
          )}
        </div>

        {(hasAbout || hasSafety || hasOwner) && (
          <div className="footer-info-grid">
            {hasAbout && (
              <div className="footer-info-card">
                {aboutTitle && <h4>{aboutTitle}</h4>}
                {aboutBody && <p>{aboutBody}</p>}
              </div>
            )}

            {hasSafety && (
              <div className="footer-info-card">
                {safetyTitle && <h4>{safetyTitle}</h4>}
                {safetyBody && <p>{safetyBody}</p>}
              </div>
            )}

            {hasOwner && (
              <div className="footer-info-card">
                {ownerTitle && <h4>{ownerTitle}</h4>}
                {editing ? (
                  <form className="owner-form" onSubmit={handleSave}>
                    <input
                      type="text"
                      className="input-control"
                      placeholder={t('footerInfo.namePlaceholder')}
                      value={draft.name}
                      onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                    />
                    <input
                      type="text"
                      className="input-control"
                      placeholder={t('footerInfo.rolePlaceholder')}
                      value={draft.role}
                      onChange={(e) => setDraft((p) => ({ ...p, role: e.target.value }))}
                    />
                    <input
                      type="text"
                      className="input-control"
                      placeholder={t('footerInfo.contactPlaceholder')}
                      value={draft.contact}
                      onChange={(e) => setDraft((p) => ({ ...p, contact: e.target.value }))}
                    />
                    <input
                      type="text"
                      className="input-control"
                      placeholder={t('footerInfo.notePlaceholder')}
                      value={draft.note}
                      onChange={(e) => setDraft((p) => ({ ...p, note: e.target.value }))}
                    />
                    <div className="meta-row">
                      <button type="submit" className="btn btn-primary btn-sm">
                        {t('footerInfo.saveBtn')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setEditing(false)}
                      >
                        {t('footerInfo.cancelBtn')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="owner-meta">
                    {displayName && <strong>{displayName}</strong>}
                    {displayRole && <span style={{ color: 'var(--text-muted)' }}>{displayRole}</span>}
                    {displayContact && <span>{displayContact}</span>}
                    {displayNote && <span style={{ color: 'var(--text-muted)' }}>{displayNote}</span>}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </footer>
  );
}
