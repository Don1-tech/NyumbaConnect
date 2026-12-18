import React, { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../../shared/services/api';
import AuthBrandPanel from './AuthBrandPanel.jsx';
import AuthPageLayout from '../components/AuthPageLayout.jsx';
import LoadingDots from '../components/LoadingDots.jsx';
import PasswordStrengthIndicator from '../components/PasswordStrengthIndicator.jsx';
import '../../../../js/password-strength.js';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const submissionInProgress = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (submissionInProgress.current) return;
    setError(''); setMessage('');
    if (password !== confirm) return setError('Passwords do not match');
    if (!globalThis.PasswordStrength.isValid(password)) {
      return setError(globalThis.PasswordStrength.passwordPolicyMessage);
    }
    submissionInProgress.current = true;
    setSubmitting(true);
    try {
      const response = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: { token: params.get('token'), password }
      });
      setMessage(response.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      submissionInProgress.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthPageLayout currentPage="login">
      <AuthBrandPanel />
      <section className="auth-main">
        <div className="auth-card">
          <h1>Choose a new password</h1>
          <p className="subtitle">Choose a strong, unique password. This link can only be used once.</p>
          <form onSubmit={submit}>
            <label className="form-group form-label">New password
              <input className="form-input" type="password" value={password} onChange={event => setPassword(event.target.value)} onFocus={() => setPasswordFocused(true)} onBlur={() => setPasswordFocused(false)} required autoComplete="new-password" />
              <PasswordStrengthIndicator password={password} visible={passwordFocused} />
            </label>
            <label className="form-group form-label">Confirm password
              <input className="form-input" type="password" value={confirm} onChange={event => setConfirm(event.target.value)} required autoComplete="new-password" />
            </label>
            {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
            {message && <p className="auth-message auth-message--success" role="status">{message}</p>}
            <button className="btn btn-primary w-full btn-lg" type="submit" disabled={submitting || !params.get('token')}>
              {submitting ? <LoadingDots label="Updating password" /> : 'Update password'}
            </button>
          </form>
          <p className="text-center mt-6 text-sm"><Link to="/login">Back to sign in</Link></p>
        </div>
      </section>
    </AuthPageLayout>
  );
}
