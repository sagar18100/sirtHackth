import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBeneficiaryImage } from '../utils/beneficiaryImages.js';

export default function SchemeList({ category, schemes, onBack, onSelectScheme }) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language === 'hi';
  const [filterText, setFilterText] = useState('');
  const [sortMode, setSortMode] = useState('all');

  const visibleSchemes = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    let list = q
      ? schemes.filter((s) =>
          `${s.name} ${s.nameHi} ${s.benefits} ${s.benefitsHi}`.toLowerCase().includes(q)
        )
      : [...schemes];

    if (sortMode === 'deadlines') {
      list = list.filter(
        (s) =>
          (s.startDate && s.startDate !== 'Not found') ||
          (s.lastDate && s.lastDate !== 'Not found')
      );
    } else if (sortMode === 'quick') {
      list.sort((a, b) => (a.rules?.length || 0) - (b.rules?.length || 0));
    }
    return list;
  }, [schemes, filterText, sortMode]);

  const categoryImg = getBeneficiaryImage(category);

  return (
    <section className="fade-in">
      <div style={{ marginBottom: '1rem' }}>
        <button type="button" className="btn" onClick={onBack}>
          ← {t('benefitsPage.backToCategories')}
        </button>
      </div>

      <div className="hero-panel hero-with-media" style={{ padding: '1.15rem 1.35rem' }}>
        <div className="hero-media-copy">
          <h2 style={{ marginTop: 0 }}>{t(`categories.${category}.title`)}</h2>
          <p style={{ marginBottom: '0.85rem' }}>{t(`categories.${category}.desc`)}</p>
          <div className="search-bar">
            <input
              type="search"
              className="search-input"
              placeholder={t('benefitsPage.searchPlaceholder')}
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
          <div className="quick-chips-row">
            <button
              type="button"
              className={`chip-btn ${sortMode === 'all' ? 'selected' : ''}`}
              onClick={() => setSortMode('all')}
            >
              {t('benefitsPage.sortAll', { count: schemes.length })}
            </button>
            <button
              type="button"
              className={`chip-btn ${sortMode === 'deadlines' ? 'selected' : ''}`}
              onClick={() => setSortMode('deadlines')}
            >
              {t('benefitsPage.sortDeadlines')}
            </button>
            <button
              type="button"
              className={`chip-btn ${sortMode === 'quick' ? 'selected' : ''}`}
              onClick={() => setSortMode('quick')}
            >
              {t('benefitsPage.sortQuick')}
            </button>
          </div>
        </div>
        {categoryImg && (
          <div className="hero-media-frame">
            <img
              src={categoryImg.src}
              alt={isHi ? categoryImg.altHi : categoryImg.altEn}
            />
          </div>
        )}
      </div>

      <div className="scheme-list">
        {visibleSchemes.map((scheme) => {
          const schemeImg = getBeneficiaryImage(scheme.category);
          const displayName = isHi ? scheme.nameHi : scheme.name;
          const displayBenefits = isHi ? scheme.benefitsHi : scheme.benefits;
          const rawDocs = isHi ? scheme.documentsHi : scheme.documents;
          const validDocs = (rawDocs || []).filter(
            (doc) => doc && doc !== 'Not found' && doc !== 'नहीं मिला'
          );
          const startDate =
            scheme.startDate && scheme.startDate !== 'Not found'
              ? scheme.startDate
              : t('checker.notFound');
          const lastDate =
            scheme.lastDate && scheme.lastDate !== 'Not found'
              ? scheme.lastDate
              : t('checker.notFound');
          const verifiedLabel =
            scheme.verified && scheme.lastVerified
              ? t('schemeCard.verifiedOn', {
                  date: String(scheme.lastVerified).slice(0, 10),
                })
              : t('schemeCard.unverified');

          return (
            <article key={scheme.slug} className="card scheme-card scheme-card-with-media">
              {schemeImg && (
                <div className="scheme-card-media">
                  <img
                    src={schemeImg.src}
                    alt={isHi ? schemeImg.altHi : schemeImg.altEn}
                    loading="lazy"
                  />
                </div>
              )}
              <div className="scheme-card-body">
              <div>
                <div className="meta-row" style={{ marginBottom: '0.5rem' }}>
                  <span
                    className={`badge ${scheme.verified ? 'badge-success' : 'badge-warning'}`}
                  >
                    {verifiedLabel}
                  </span>
                  <span className="badge badge-primary">
                    {t('schemeCard.rulesBadge', { count: scheme.rules?.length || 0 })}
                  </span>
                  <span className="badge badge-muted">
                    {t('benefitsPage.docsBadge', { count: validDocs.length })}
                  </span>
                  {isHi && scheme.machineTranslatedHi && (
                    <span className="badge badge-muted">{t('schemeCard.machineTranslated')}</span>
                  )}
                </div>

                <h3>{displayName}</h3>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                  {displayBenefits}
                </p>

                <div className="scheme-meta-grid">
                  <div className="scheme-meta-box">
                    <span className="scheme-meta-label">{t('checker.startDateLabel')}</span>
                    <strong className="scheme-meta-value">{startDate}</strong>
                  </div>
                  <div className="scheme-meta-box">
                    <span className="scheme-meta-label">{t('checker.lastDateLabel')}</span>
                    <strong className="scheme-meta-value">{lastDate}</strong>
                  </div>
                </div>

                <div className="scheme-docs-preview">
                  <div className="scheme-meta-label" style={{ marginBottom: '0.3rem' }}>
                    {t('checker.documentsLabel')}
                  </div>
                  {validDocs.length > 0 ? (
                    <ul>
                      {validDocs.slice(0, 3).map((doc, idx) => (
                        <li key={idx}>{doc}</li>
                      ))}
                      {validDocs.length > 3 && (
                        <li className="scheme-docs-more">
                          {t('benefitsPage.moreDocs', { count: validDocs.length - 3 })}
                        </li>
                      )}
                    </ul>
                  ) : (
                    <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      {t('checker.notFound')}
                    </span>
                  )}
                </div>
              </div>

              <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                <a href={scheme.officialUrl} target="_blank" rel="noopener noreferrer">
                  {t('schemeCard.officialSource')} ↗
                </a>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onSelectScheme(scheme)}
                >
                  {t('schemeCard.checkEligibility')}
                </button>
              </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
