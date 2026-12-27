import React, { useEffect, useState } from 'react';
import {
  authSignup,
  authSignin,
  authForgotPassword,
  authResetPassword,
} from '../api/client.js';

export default function AuthModal({
  open,
  initialMode = 'signin',
  initialResetToken = '',
  contextMessage = '',
  onSuccess,
  onClose,
}) {
  const [mode, setMode] = useState(initialMode); // signin | signup | forgot | reset
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialResetToken ? 'reset' : initialMode);
      setResetToken(initialResetToken || '');
      setError('');
      setInfo('');
    }
  }, [open, initialMode, initialResetToken]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setInfo('');
    try {
      if (mode === 'signup') {
        const res = await authSignup({ name, email, password });
        onSuccess(res);
      } else if (mode === 'signin') {
        const res = await authSignin({ email, password });
        onSuccess(res);
      } else if (mode === 'forgot') {
        const res = await authForgotPassword(email);
        setInfo(res.message || 'Check your email for the password reset link.');
      } else if (mode === 'reset') {
        const res = await authResetPassword({ token: resetToken, newPassword: password });
        setInfo(res.message || 'Password updated. You can sign in now.');
        setMode('signin');
        setPassword('');
      }
    } catch (err) {
      setError(err.message || 'Action failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === 'signup'
      ? 'Create Account'
      : mode === 'forgot'
        ? 'Forgot Password'
        : mode === 'reset'
          ? 'Set New Password'
          : 'Sign In';

  return (
    <div
      className="auth-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="auth-modal fade-in">
        <div className="meta-row" style={{ justifyContent: 'space-between', marginBottom: '0.75rem' }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>

        <div className="banner banner-info" style={{ fontSize: '0.82rem', padding: '0.55rem 0.75rem', marginBottom: '0.85rem' }}>
          {contextMessage || 'Guest drafts stay local on this device until you sign in. Sign in to sync checklists, past eval reports, and permanent vault items to the cloud.'}
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            className={`chip-btn ${mode === 'signin' ? 'selected' : ''}`}
            onClick={() => { setMode('signin'); setError(''); setInfo(''); }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`chip-btn ${mode === 'signup' ? 'selected' : ''}`}
            onClick={() => { setMode('signup'); setError(''); setInfo(''); }}
          >
            Sign Up
          </button>
          <button
            type="button"
            className={`chip-btn ${mode === 'forgot' || mode === 'reset' ? 'selected' : ''}`}
            onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}
          >
            Forgot Password
          </button>
        </div>

        {error && <div className="banner banner-danger" style={{ fontSize: '0.84rem', marginTop: '0.75rem' }}>{error}</div>}
        {info && <div className="banner banner-success" style={{ fontSize: '0.84rem', marginTop: '0.75rem' }}>{info}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'signup' && (
            <label className="auth-field">
              <span>Full Name</span>
              <input
                type="text"
                className="input-control"
                style={{ maxWidth: '100%' }}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                placeholder="Your name"
              />
            </label>
          )}

          {mode !== 'reset' && (
            <label className="auth-field">
              <span>Email</span>
              <input
                type="email"
                className="input-control"
                style={{ maxWidth: '100%' }}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
              />
            </label>
          )}

          {mode === 'reset' && (
            <label className="auth-field">
              <span>Reset Token</span>
              <input
                type="text"
                className="input-control"
                style={{ maxWidth: '100%' }}
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                required
                placeholder="Paste reset token from email"
              />
            </label>
          )}

          {mode !== 'forgot' && (
            <label className="auth-field">
              <span>{mode === 'reset' ? 'New Password' : 'Password'}</span>
              <input
                type="password"
                className="input-control"
                style={{ maxWidth: '100%' }}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'signin' ? 1 : 6}
                placeholder="Minimum 6 characters"
              />
            </label>
          )}

          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%', marginTop: '0.25rem' }}>
            {submitting ? 'Please wait...' : title}
          </button>
        </form>

        {mode === 'forgot' && (
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: '100%', marginTop: '0.6rem' }}
            onClick={() => { setMode('reset'); setError(''); setInfo(''); }}
          >
            Already have a reset token?
          </button>
        )}
      </div>
    </div>
  );
}
