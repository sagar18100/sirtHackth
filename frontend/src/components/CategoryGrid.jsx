import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBeneficiaryImage } from '../utils/beneficiaryImages.js';

const CATEGORY_CARDS = [
  { id: 'Students', key: 'Students', icon: '🎓', working: true },
  { id: 'Farmers', key: 'Farmers', icon: '🌾', working: true },
  { id: 'Women', key: 'Women', icon: '👩', working: true },
  { id: 'SeniorCitizens', key: 'SeniorCitizens', icon: '👴', working: false },
  { id: 'PwD', key: 'PwD', icon: '♿', working: false },
  { id: 'Entrepreneurs', key: 'Entrepreneurs', icon: '🏭', working: false },
  { id: 'Housing', key: 'Housing', icon: '🏠', working: false },
  { id: 'Healthcare', key: 'Healthcare', icon: '🏥', working: false },
  { id: 'Skill', key: 'Skill', icon: '🛠️', working: false },
  { id: 'Pension', key: 'Pension', icon: '🏦', working: false },
];

const RECENT_STORAGE_KEY = 'scheme_agent_recent';

function getRecentSlugs() {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function CategoryGrid({
  schemes = [],
  countsByCategory,
  onSelectCategory,
  onSelectScheme,
}) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language === 'hi';
  const [searchQuery, setSearchQuery] = useState('');
  const [comingSoonNotice, setComingSoonNotice] = useState('');

  const quickTagsRaw = t('benefitsPage.quickTags', { returnObjects: true });
  const quickTags = Array.isArray(quickTagsRaw) ? quickTagsRaw : [];

  const recentSchemes = useMemo(() => {
    const slugs = getRecentSlugs();
    return slugs
      .map((slug) => schemes.find((s) => s.slug === slug))
      .filter(Boolean)
      .slice(0, 3);
  }, [schemes]);

  const matchingSchemes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return schemes.filter((s) => {
      const hay = `${s.name} ${s.nameHi} ${s.benefits} ${s.benefitsHi} ${s.category}`.toLowerCase();
      return hay.includes(q);
    });
  }, [schemes, searchQuery]);

  const activeCategoriesCount = Object.keys(countsByCategory || {}).filter(
    (k) => (countsByCategory[k] || 0) > 0
  ).length;
  const readableSourcesCount = schemes.filter((s) => s.corpusStatus?.readable).length;

  const scrollToAgent = () => {
    const el = document.getElementById('agent-discovery-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = el.querySelector('input');
      if (input) input.focus({ preventScroll: true });
    }
  };

  return (
    <section className="fade-in">
      <div className="hero-panel hero-panel-centered">
        <p className="welcome-eyebrow">{t('benefitsPage.welcomeEyebrow')}</p>
        <span className="badge badge-primary">{t('benefitsPage.heroBadge')}</span>
        <h2>{t('benefitsPage.heading')}</h2>
        <p>{t('benefitsPage.subheading')}</p>

        <div className="hero-cta-row">
          <button type="button" className="btn btn-primary btn-hero" onClick={scrollToAgent}>
            {isHi ? 'मेरे लिए योजनाएं खोजें →' : 'Find Schemes For You →'}
          </button>
        </div>

        <div className="search-bar" style={{ width: '100%', maxWidth: '720px' }}>
          <input
            type="search"
            className="search-input"
            style={{ borderRadius: '999px', paddingLeft: '1.15rem' }}
            placeholder={t('benefitsPage.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={t('benefitsPage.searchPlaceholder')}
          />
          {searchQuery && (
            <button
              type="button"
              className="btn"
              style={{ borderRadius: '999px' }}
              onClick={() => setSearchQuery('')}
            >
              {t('benefitsPage.clearSearch')}
            </button>
          )}
        </div>

        {quickTags.length > 0 && (
          <div className="quick-chips-row" style={{ justifyContent: 'center' }}>
            <span className="quick-chips-label">{t('benefitsPage.quickTagsLabel')}</span>
            {quickTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`chip-btn ${searchQuery.toLowerCase() === tag.toLowerCase() ? 'selected' : ''}`}
                onClick={() =>
                  setSearchQuery((prev) =>
                    prev.toLowerCase() === tag.toLowerCase() ? '' : tag
                  )
                }
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="stats-strip" aria-label="Platform Stats">
        <div className="stat-tile">
          <div className="stat-value">{schemes.length}</div>
          <div className="stat-label">{isHi ? 'कुल योजनाएं' : 'Total Schemes'}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-value">{activeCategoriesCount}</div>
          <div className="stat-label">{isHi ? 'सक्रिय श्रेणियां' : 'Active Categories'}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-value">{readableSourcesCount}/{schemes.length}</div>
          <div className="stat-label">{isHi ? 'पठनीय आधिकारिक स्रोत' : 'Official Sources Readable'}</div>
        </div>
      </div>

      <div className="section-header-centered">
        <h2>{isHi ? 'श्रेणी के अनुसार योजनाएं खोजें' : 'Find Schemes Based on Categories'}</h2>
        <p>{isHi ? 'अपनी श्रेणी चुनें या ऊपर AI एजेंट से पूछें' : 'Select a citizen category below to browse verified schemes & eligibility rules'}</p>
      </div>

      {recentSchemes.length > 0 && !searchQuery.trim() && (
        <div className="recent-strip fade-in">
          <span className="quick-chips-label">{t('benefitsPage.recentChecks')}:</span>
          <div className="quick-chips-row" style={{ marginTop: 0 }}>
            {recentSchemes.map((s) => (
              <button
                key={s.slug}
                type="button"
                className="chip-btn"
                onClick={() => onSelectScheme(s)}
              >
                ⏱️ {isHi ? s.nameHi : s.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {comingSoonNotice && (
        <div className="banner banner-info fade-in" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
          <span>{comingSoonNotice}</span>
          <button type="button" className="btn btn-sm" onClick={() => setComingSoonNotice('')}>
            ✕
          </button>
        </div>
      )}

      {searchQuery.trim() ? (
        <div className="fade-in">
          <div className="section-header">
            <h3 style={{ margin: 0 }}>
              {t('benefitsPage.searchResults', { count: matchingSchemes.length })}
            </h3>
          </div>

          {matchingSchemes.length === 0 ? (
            <div className="card">
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                {t('benefitsPage.noSearchMatches')}
              </p>
            </div>
          ) : (
            <div className="scheme-list">
              {matchingSchemes.map((scheme) => {
                const img = getBeneficiaryImage(scheme.category);
                return (
                <article key={scheme.slug} className="card scheme-card scheme-card-with-media">
                  {img && (
                    <div className="scheme-card-media">
                      <img
                        src={img.src}
                        alt={isHi ? img.altHi : img.altEn}
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="scheme-card-body">
                    <div>
                      <div className="meta-row" style={{ marginBottom: '0.5rem' }}>
                        <span className="badge badge-primary">
                          {t(`categories.${scheme.category}.title`)}
                        </span>
                        <span className={`badge ${scheme.verified ? 'badge-success' : 'badge-warning'}`}>
                          {scheme.verified && scheme.lastVerified
                            ? t('schemeCard.verifiedOn', {
                                date: String(scheme.lastVerified).slice(0, 10),
                              })
                            : t('schemeCard.unverified')}
                        </span>
                      </div>
                      <h3>{isHi ? scheme.nameHi : scheme.name}</h3>
                      <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                        {isHi ? scheme.benefitsHi : scheme.benefits}
                      </p>
                    </div>
                    <div className="meta-row" style={{ justifyContent: 'space-between', marginTop: '0.85rem' }}>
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
          )}
        </div>
      ) : (
        <div className="category-grid">
          {CATEGORY_CARDS.map((cat) => {
            const count = countsByCategory[cat.id] || 0;
            const catTitle = t(`categories.${cat.key}.title`);
            const catImg = cat.working ? getBeneficiaryImage(cat.id) : null;
            return (
              <div
                key={cat.id}
                className={`category-card ${cat.working ? `active cat-accent-${cat.id}` : 'disabled'}`}
                onClick={() => {
                  if (cat.working) {
                    setComingSoonNotice('');
                    onSelectCategory(cat.id);
                  } else {
                    setComingSoonNotice(t('benefitsPage.comingSoonToast', { name: catTitle }));
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (cat.working) {
                      setComingSoonNotice('');
                      onSelectCategory(cat.id);
                    } else {
                      setComingSoonNotice(t('benefitsPage.comingSoonToast', { name: catTitle }));
                    }
                  }
                }}
              >
                <div style={{ width: '100%' }}>
                  {catImg && (
                    <div className="category-card-thumb">
                      <img
                        src={catImg.src}
                        alt={isHi ? catImg.altHi : catImg.altEn}
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="category-card-top">
                    {!catImg && (
                      <span className="category-icon" aria-hidden="true">
                        {cat.icon}
                      </span>
                    )}
                    {cat.working ? (
                      <span className="badge badge-primary">
                        {cat.icon} {t('benefitsPage.schemesCount', { count })}
                      </span>
                    ) : (
                      <span className="badge badge-muted">{t('benefitsPage.comingSoon')}</span>
                    )}
                  </div>
                  <h3>{catTitle}</h3>
                  <p>{t(`categories.${cat.key}.desc`)}</p>
                </div>
                {cat.working && (
                  <div className="category-cta">{t('benefitsPage.viewSchemesCta')}</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
