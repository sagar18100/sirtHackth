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
import AccountDrawer from './components/AccountDrawer.jsx';
import AuthModal from './components/AuthModal.jsx';
import {
  checkBackendHealth,
  fetchSchemes,
  getStoredAuthToken,
  setStoredAuthToken,
  authMe,
  fetchSavedChecklists,
  saveCloudChecklist,
  deleteCloudChecklist,
  fetchSavedEvalReports,
  saveCloudEvalReport,
  deleteCloudEvalReport,
} from './api/client.js';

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
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(() => !getStoredAuthToken());
  const [entryMode, setEntryMode] = useState(null); // null | 'guest' | 'signed_in'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('signin');
  const [authContextMsg, setAuthContextMsg] = useState('');
  const [urlResetToken, setUrlResetToken] = useState('');
  const [savedChecklists, setSavedChecklists] = useState([]);
  const [savedEvalReports, setSavedEvalReports] = useState([]);

  const loadCloudData = useCallback(async () => {
    try {
      const [clRes, erRes] = await Promise.all([
        fetchSavedChecklists(),
        fetchSavedEvalReports(),
      ]);
      setSavedChecklists(clRes.checklists || []);
      setSavedEvalReports(erRes.reports || []);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rt = params.get('resetToken');
    if (rt) {
      setUrlResetToken(rt);
      setAuthModalMode('reset');
      setAuthModalOpen(true);
      setEntryMode('guest');
    }

    if (getStoredAuthToken()) {
      authMe()
        .then((res) => {
          if (res?.user) {
            setUser(res.user);
            setEntryMode('signed_in');
            loadCloudData();
          }
        })
        .catch(() => {
          setStoredAuthToken('');
          setUser(null);
        })
        .finally(() => setAuthChecked(true));
    } else {
      setAuthChecked(true);
    }
  }, [loadCloudData]);

  const openAuthModal = (mode = 'signin', contextMsg = '') => {
    setDrawerOpen(false);
    setAuthModalMode(mode);
    setAuthContextMsg(contextMsg);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (res) => {
    if (res?.token) setStoredAuthToken(res.token);
    if (res?.user) {
      setUser(res.user);
      setEntryMode('signed_in');
    }
    setAuthModalOpen(false);
    setUrlResetToken('');
    loadCloudData();
  };

  const handleSignOut = () => {
    setStoredAuthToken('');
    setUser(null);
    setEntryMode(null);
    setSavedChecklists([]);
    setSavedEvalReports([]);
    setDrawerOpen(false);
  };

  const handleSaveChecklistToCloud = async (payload) => {
    if (!user) {
      openAuthModal(
        'signin',
        'Sign in to save this checklist to the cloud. Guest drafts stay local on this device.'
      );
      return false;
    }
    await saveCloudChecklist(payload);
    await loadCloudData();
    return true;
  };

  const handleSaveEvalReportToCloud = async (payload) => {
    if (!user) {
      openAuthModal(
        'signin',
        'Sign in to save evaluation reports to the cloud. Guest reports stay session-only.'
      );
      return false;
    }
    await saveCloudEvalReport(payload);
    await loadCloudData();
    return true;
  };

  const handleDeleteChecklist = async (id) => {
    await deleteCloudChecklist(id);
    setSavedChecklists((prev) => prev.filter((c) => c._id !== id));
  };

  const handleDeleteEvalReport = async (id) => {
    await deleteCloudEvalReport(id);
    setSavedEvalReports((prev) => prev.filter((r) => r._id !== id));
  };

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

  if (authChecked && !user && entryMode !== 'guest') {
    return (
      <div className="entry-gate-shell">
        <div className="civic-accent-strip" aria-hidden="true" />
        <div className="entry-gate-card fade-in">
          <div className="brand-mark" style={{ margin: '0 auto 1rem', width: 52, height: 52 }} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2L4 5v6c0 5.25 3.4 10.1 8 11 4.6-.9 8-5.75 8-11V5l-8-3z" />
              <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h1 style={{ margin: '0 0 0.45rem', fontSize: '1.45rem' }}>{t('appTitle')}</h1>
          <p style={{ margin: '0 0 1.4rem', color: 'var(--text-muted)', fontSize: '0.94rem' }}>
            {t('appSubtitle')}
          </p>

          <div className="entry-gate-actions">
            <button
              type="button"
              className="btn btn-primary btn-hero"
              style={{ width: '100%' }}
              onClick={() => openAuthModal('signin')}
            >
              Sign In
            </button>
            <button
              type="button"
              className="btn btn-hero"
              style={{ width: '100%' }}
              onClick={() => openAuthModal('signup')}
            >
              Sign Up
            </button>
            <button
              type="button"
              className="btn"
              style={{ width: '100%' }}
              onClick={() => setEntryMode('guest')}
            >
              Continue as Guest
            </button>
          </div>

          <p style={{ margin: '1rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Guest Mode lets you explore schemes, run eligibility checks, and use optional OCR locally. Sign in to unlock your account menu and cloud-saved checklists &amp; reports.
          </p>
        </div>

        <AuthModal
          open={authModalOpen}
          initialMode={authModalMode}
          initialResetToken={urlResetToken}
          contextMessage={authContextMsg}
          onSuccess={handleAuthSuccess}
          onClose={() => setAuthModalOpen(false)}
        />
      </div>
    );
  }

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
        onOpenMenu={() => setDrawerOpen(true)}
        onOpenSignIn={() => openAuthModal('signin')}
        user={user}
        backendStatus={backendStatus}
        onRetryBackend={loadAppData}
      />

      <AccountDrawer
        open={drawerOpen}
        user={user}
        savedChecklists={savedChecklists}
        savedEvalReports={savedEvalReports}
        onClose={() => setDrawerOpen(false)}
        onSignOut={handleSignOut}
        onOpenChecklistScheme={(slug) => {
          const found = schemes.find((s) => s.slug === slug);
          if (found) {
            setSelectedCategory(found.category);
            setSelectedScheme(found);
            setShowEvalReport(false);
          }
          setDrawerOpen(false);
        }}
        onDeleteChecklist={handleDeleteChecklist}
        onDeleteEvalReport={handleDeleteEvalReport}
        onOpenEvalReport={() => {
          setShowEvalReport(true);
          setSelectedScheme(null);
          setDrawerOpen(false);
        }}
      />

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        initialResetToken={urlResetToken}
        contextMessage={authContextMsg}
        onSuccess={handleAuthSuccess}
        onClose={() => setAuthModalOpen(false)}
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
          <EvaluationReport
            user={user}
            onSaveToCloud={handleSaveEvalReportToCloud}
            onBack={() => setShowEvalReport(false)}
          />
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
            user={user}
            onSaveToCloud={handleSaveChecklistToCloud}
            onRequireAuth={openAuthModal}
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
