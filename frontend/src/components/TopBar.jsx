import React from 'react';
import { useTranslation } from 'react-i18next';

export default function TopBar({
  theme,
  onToggleTheme,
  onGoHome,
  onOpenEvaluation,
  onOpenMenu,
  onOpenSignIn,
  user = null,
  backendStatus = 'checking',
  onRetryBackend,
}) {
  const { t, i18n } = useTranslation();

  const toggleLanguage = () => {
    const next = i18n.language === 'hi' ? 'en' : 'hi';
    i18n.changeLanguage(next);
    localStorage.setItem('scheme_agent_lang', next);
  };

  const handleBrandKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onGoHome();
    }
  };

  const statusLabel =
    backendStatus === 'online'
      ? t('topBar.backendOnline')
      : backendStatus === 'offline'
        ? t('topBar.backendOffline')
        : t('topBar.backendChecking');

  return (
    <>
      <div className="civic-accent-strip" aria-hidden="true" />
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="meta-row" style={{ gap: '0.6rem', flexWrap: 'nowrap' }}>
            {user && (
              <button
                type="button"
                className="hamburger-btn"
                onClick={onOpenMenu}
                aria-label="Open account menu"
                title={`Signed in: ${user.email}`}
              >
                <span />
                <span />
                <span />
              </button>
            )}
            <div
              className="brand"
              onClick={onGoHome}
              onKeyDown={handleBrandKeyDown}
              role="button"
              tabIndex={0}
            >
            <div className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L4 5v6c0 5.25 3.4 10.1 8 11 4.6-.9 8-5.75 8-11V5l-8-3z" />
                <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <h1 className="brand-title">{t('appTitle')}</h1>
              <p className="brand-sub">{t('appSubtitle')}</p>
            </div>
          </div>
          </div>
          <div className="top-controls">
            <button
              type="button"
              className={`status-pill status-${backendStatus}`}
              onClick={onRetryBackend}
              title={statusLabel}
            >
              <span className="status-dot" aria-hidden="true" />
              <span>{statusLabel}</span>
            </button>
            {!user && onOpenSignIn && (
              <button type="button" className="btn btn-primary" onClick={onOpenSignIn}>
                Sign In
              </button>
            )}
            <button type="button" className="btn" onClick={onOpenEvaluation}>
              📊 {t('topBar.evalReport')}
            </button>
            <button type="button" className="btn" onClick={toggleLanguage}>
              🌐 {t('topBar.languageToggle')}
            </button>
            <button type="button" className="btn" onClick={onToggleTheme}>
              {theme === 'light' ? `🌙 ${t('topBar.darkMode')}` : `☀️ ${t('topBar.lightMode')}`}
            </button>
          </div>
        </div>
      </header>
    </>
  );
}
