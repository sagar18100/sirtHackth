import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import TopBar from './components/TopBar.jsx';
import AgentPipelineBanner from './components/AgentPipelineBanner.jsx';
import AgentDiscoveryBox from './components/AgentDiscoveryBox.jsx';
import CategoryGrid from './components/CategoryGrid.jsx';
import SchemeList from './components/SchemeList.jsx';
import SchemeChecker from './components/SchemeChecker.jsx';
import FooterInfoBox from './components/FooterInfoBox.jsx';
import YourSiriPopup from './components/YourSiriPopup.jsx';
import EvaluationReport from './components/EvaluationReport.jsx';
import { checkBackendHealth, fetchSchemes } from './api/client.js';

export default function App() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language === 'hi';

  const [theme, setTheme] = useState(
    () => localStorage.getItem('scheme_agent_theme') || 'light'
  );
  const [schemes, setSchemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [backendStatus, setBackendStatus] = useState('checking');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedScheme, setSelectedScheme] = useState(null);
  const [showEvalReport, setShowEvalReport] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('scheme_agent_theme', theme);
  }, [theme]);

  const loadAppData = useCallback(async () => {
    setLoading(true);
    setError('');
    setBackendStatus('checking');
    try {
      const [healthRes, schemesRes] = await Promise.all([
        checkBackendHealth().catch(() => null),
        fetchSchemes(),
      ]);
      setSchemes(schemesRes.schemes || []);
      setBackendStatus(healthRes?.ok ? 'online' : 'offline');
    } catch (err) {
      setBackendStatus('offline');
      setError(err.message || 'Unable to load schemes from backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAppData();
  }, [loadAppData]);

  const countsByCategory = useMemo(() => {
    const counts = {};
    for (const s of schemes) {
      counts[s.category] = (counts[s.category] || 0) + 1;
    }
    return counts;
  }, [schemes]);

  const categorySchemes = useMemo(
    () => schemes.filter((s) => s.category === selectedCategory),
    [schemes, selectedCategory]
  );

  const handleGoHome = () => {
    setSelectedScheme(null);
    setSelectedCategory(null);
    setShowEvalReport(false);
  };

  const activeCategoryForCrumb = selectedCategory || selectedScheme?.category || null;

  return (
    <div className="app-shell">
      <TopBar
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        onGoHome={handleGoHome}
        onOpenEvaluation={() => {
          setShowEvalReport(true);
          setSelectedScheme(null);
        }}
        backendStatus={backendStatus}
        onRetryBackend={loadAppData}
      />

      <main className="main-content">
        {(activeCategoryForCrumb || selectedScheme) && (
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <button type="button" className="crumb-btn" onClick={handleGoHome}>
              {t('breadcrumbs.home')}
            </button>
            {activeCategoryForCrumb && (
              <>
                <span>/</span>
                <button
                  type="button"
                  className="crumb-btn"
                  onClick={() => {
                    setSelectedCategory(activeCategoryForCrumb);
                    setSelectedScheme(null);
                  }}
                >
                  {t(`categories.${activeCategoryForCrumb}.title`)}
                </button>
              </>
            )}
            {selectedScheme && (
              <>
                <span>/</span>
                <span>{isHi ? selectedScheme.nameHi : selectedScheme.name}</span>
              </>
            )}
          </nav>
        )}

        {loading && (
          <div className="fade-in">
            <div className="card loader">
              <div className="spinner" aria-hidden="true" />
              <span>{t('benefitsPage.loadingSchemes')}</span>
            </div>
            <div className="skeleton-grid" aria-hidden="true">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton-card" />
              ))}
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="card retry-card fade-in">
            <div className="banner banner-danger" style={{ marginBottom: '0.85rem' }}>
              <strong>{t('benefitsPage.retryTitle')}:</strong> {error}
            </div>
            <p style={{ margin: '0 0 1rem', color: 'var(--text-muted)' }}>
              {t('benefitsPage.retryHint')}
            </p>
            <button type="button" className="btn btn-primary" onClick={loadAppData}>
              ↻ {t('benefitsPage.retryButton')}
            </button>
          </div>
        )}

        {!loading && !error && showEvalReport && (
          <EvaluationReport onBack={() => setShowEvalReport(false)} />
        )}

        {!loading && !error && !showEvalReport && !selectedCategory && !selectedScheme && (
          <>
            <CategoryGrid
              schemes={schemes}
              countsByCategory={countsByCategory}
              onSelectCategory={(cat) => {
                setSelectedCategory(cat);
                setSelectedScheme(null);
              }}
              onSelectScheme={(scheme) => {
                setSelectedCategory(scheme.category);
                setSelectedScheme(scheme);
              }}
            />
            <div style={{ marginTop: '1.5rem' }}>
              <AgentPipelineBanner />
              <AgentDiscoveryBox
                schemes={schemes}
                onSelectScheme={(scheme) => {
                  setSelectedCategory(scheme.category);
                  setSelectedScheme(scheme);
                }}
              />
            </div>
          </>
        )}

        {!loading && !error && !showEvalReport && selectedCategory && !selectedScheme && (
          <SchemeList
            category={selectedCategory}
            schemes={categorySchemes}
            onBack={() => setSelectedCategory(null)}
            onSelectScheme={(scheme) => setSelectedScheme(scheme)}
          />
        )}

        {!loading && !error && !showEvalReport && selectedScheme && (
          <SchemeChecker
            scheme={selectedScheme}
            allSchemes={schemes}
            onSelectScheme={(altScheme) => {
              setSelectedCategory(altScheme.category);
              setSelectedScheme(altScheme);
            }}
            onBack={() => setSelectedScheme(null)}
          />
        )}
      </main>

      <FooterInfoBox />

      <YourSiriPopup
        activeScheme={selectedScheme}
        schemes={schemes}
        onOpenScheme={(scheme) => {
          setSelectedCategory(scheme.category);
          setSelectedScheme(scheme);
        }}
      />
    </div>
  );
}
