import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { verifyDocumentOcr } from '../api/client.js';

const MAX_BYTES = 4 * 1024 * 1024;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export default function DocumentOcrPanel({
  schemeSlug,
  expectedDocument,
  userAnswers = {},
  user = null,
  onRequireAuth,
  onConfirmChecked,
  onClose,
}) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language === 'hi';

  const [selectedFile, setSelectedFile] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleFileChange = (e) => {
    setError('');
    setResult(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(t('ocr.fileTooLarge'));
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleVerify = async () => {
    if (!selectedFile || checking) return;
    setChecking(true);
    setError('');
    setResult(null);
    try {
      const fileBase64 = await readFileAsDataUrl(selectedFile);
      const res = await verifyDocumentOcr({
        schemeSlug,
        expectedDocument,
        fileName: selectedFile.name,
        mimeType: selectedFile.type || 'image/png',
        fileBase64,
        userAnswers,
        preferredLanguage: isHi ? 'hi' : 'en',
      });
      setResult(res);
    } catch (err) {
      setError(err.message || t('ocr.failed'));
    } finally {
      setChecking(false);
    }
  };

  const badgeClass =
    result?.status === 'Ready'
      ? 'badge-success'
      : result?.status === 'Blocked (Sensitive ID)' || result?.status === 'Wrong Document'
        ? 'badge-danger'
        : 'badge-warning';

  const safeFacts = result?.extractedSafeFacts ? Object.entries(result.extractedSafeFacts) : [];
  const fieldMatching = Array.isArray(result?.fieldMatching) ? result.fieldMatching : [];
  const matchedFieldsCount = fieldMatching.filter((m) => m.matchStatus === 'matched').length;
  const matchPct =
    fieldMatching.length > 0 ? Math.round((matchedFieldsCount / fieldMatching.length) * 100) : 0;
  const warnings = isHi ? result?.warningsHi || [] : result?.warningsEn || [];

  return (
    <div className="ocr-panel-card fade-in" role="region" aria-label={t('ocr.title')}>
      <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
        <div>
          <span className="badge badge-primary">{t('ocr.optionalBadge')}</span>
          <h4 style={{ margin: '0.35rem 0 0' }}>
            {t('ocr.title')}: <span style={{ fontWeight: 500 }}>{expectedDocument}</span>
          </h4>
        </div>
        <button type="button" className="btn btn-sm" onClick={onClose}>
          ✕ {t('ocr.close')}
        </button>
      </div>

      <div className="banner banner-info" style={{ fontSize: '0.82rem', padding: '0.6rem 0.8rem', marginBottom: '0.75rem' }}>
        🛡️ {t('ocr.privacyNotice')}
      </div>

      <div className="meta-row" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={handleFileChange}
          disabled={checking}
          aria-label={t('ocr.selectFile')}
        />
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!selectedFile || checking}
          onClick={handleVerify}
        >
          {checking ? t('ocr.checking') : t('ocr.verifyBtn')}
        </button>
      </div>

      {checking && (
        <div className="progress-track" style={{ marginTop: '0.7rem' }} aria-label="Scanning document">
          <div className="progress-fill progress-indeterminate" />
        </div>
      )}

      {error && (
        <div className="banner banner-danger" style={{ marginTop: '0.75rem', fontSize: '0.84rem' }}>
          {error}
        </div>
      )}

      {result && (
        <div className="detail-tile" style={{ marginTop: '0.85rem' }}>
          <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <span className={`badge ${badgeClass}`}>{result.status}</span>
            <span className="badge badge-muted">
              {t('ocr.readabilityLabel')}: {result.readability}
            </span>
          </div>

          <p style={{ margin: '0.3rem 0 0.6rem', fontSize: '0.88rem' }}>{result.message}</p>

          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
            <strong>{t('ocr.detectedLabel')}:</strong> {result.detectedDocumentType}
          </div>

          {fieldMatching.length > 0 && (
            <div className="ocr-match-box">
              <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                <span className="scheme-meta-label">
                  {isHi ? 'रीयल-टाइम फ़ील्ड मिलान' : 'Real-Time Field Matching Feedback'}
                </span>
                <span className={`badge ${matchPct === 100 ? 'badge-success' : 'badge-warning'}`}>
                  {matchedFieldsCount}/{fieldMatching.length} {isHi ? 'मेल' : 'matched'} ({matchPct}%)
                </span>
              </div>
              <div className="progress-track" style={{ margin: '0.35rem 0 0.6rem' }}>
                <div
                  className={`progress-fill ${matchPct === 100 ? 'complete' : ''}`}
                  style={{ width: `${matchPct}%` }}
                />
              </div>
              {fieldMatching.map((fm) => (
                <div key={fm.field} className="ocr-match-row">
                  <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                    <strong style={{ fontSize: '0.84rem' }}>
                      {isHi ? fm.labelHi : fm.labelEn}
                    </strong>
                    <span
                      className={`badge ${
                        fm.matchStatus === 'matched'
                          ? 'badge-success'
                          : fm.matchStatus === 'mismatch'
                            ? 'badge-danger'
                            : 'badge-warning'
                      }`}
                    >
                      {fm.matchStatus === 'matched'
                        ? isHi ? 'मेल खाता है' : 'Matched'
                        : fm.matchStatus === 'mismatch'
                          ? isHi ? 'अंतर मिला' : 'Mismatch'
                          : isHi ? 'दस्तावेज़ में नहीं मिला' : 'Missing in Doc'}
                    </span>
                  </div>
                  <div className="ocr-match-values">
                    <span>{isHi ? 'दस्तावेज़:' : 'Doc:'} <strong>{fm.documentValue ?? '—'}</strong></span>
                    {fm.profileValue !== null && (
                      <span>{isHi ? 'प्रोफ़ाइल:' : 'Your Answer:'} <strong>{String(fm.profileValue)}</strong></span>
                    )}
                    <span>{isHi ? 'नियम:' : 'Rule:'} <code>{fm.officialRequirement}</code></span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.18rem' }}>
                    {isHi ? fm.messageHi : fm.messageEn}
                  </div>
                </div>
              ))}
            </div>
          )}

          {safeFacts.length > 0 && (
            <div className="facts-strip" style={{ marginBottom: '0.6rem' }}>
              <span className="scheme-meta-label">{t('ocr.safeFactsLabel')}:</span>
              {safeFacts.map(([k, v]) => (
                <span key={k} className="badge badge-muted">
                  {k}: {String(v)}
                </span>
              ))}
            </div>
          )}

          {result.ruleChecks?.length > 0 && fieldMatching.length === 0 && (
            <div style={{ marginBottom: '0.6rem' }}>
              <div className="scheme-meta-label" style={{ marginBottom: '0.25rem' }}>
                {t('ocr.ruleCheckLabel')}
              </div>
              {result.ruleChecks.map((rc, i) => (
                <div key={i} className="comparison-item" style={{ marginBottom: '0.35rem', padding: '0.5rem 0.65rem' }}>
                  <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.84rem' }}>
                      {isHi ? rc.reasonHi : rc.reasonEn}
                    </span>
                    <span className={`badge ${rc.outcome === 'pass' ? 'badge-success' : 'badge-danger'}`}>
                      {rc.outcome}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {warnings.length > 0 && (
            <ul style={{ margin: '0.25rem 0 0.6rem', paddingLeft: '1.1rem', fontSize: '0.82rem', color: 'var(--warning)' }}>
              {warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}

          <div className="meta-row" style={{ justifyContent: 'space-between', marginTop: '0.5rem' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {result.disclaimer}
            </span>
            <div className="meta-row" style={{ gap: '0.4rem' }}>
              {onRequireAuth && !user && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    onRequireAuth(
                      'signin',
                      'Permanent document vault saving requires Sign In. Guest OCR stays in-memory only for this session.'
                    )
                  }
                >
                  🔒 Save to Vault
                </button>
              )}
              {result.status === 'Ready' && onConfirmChecked && (
                <button type="button" className="btn btn-primary btn-sm" onClick={onConfirmChecked}>
                  ✓ {t('ocr.markChecked')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
