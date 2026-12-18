import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../../shared/services/api';
import AuthBrandPanel from './AuthBrandPanel.jsx';
import AuthPageLayout from '../components/AuthPageLayout.jsx';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true); setError(''); setMessage('');
    try {
      const response = await apiRequest('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } });
      setMessage(response.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPageLayout currentPage="login">
      <AuthBrandPanel />
      <section className="auth-main">
        <div className="auth-card">
          <h1>Reset your password</h1>
          <p className="subtitle">Enter your email and we’ll send reset instructions if an account exists.</p>
          <form onSubmit={submit}>
            <label className="form-group form-label" htmlFor="reset-email">Email address
              <input id="reset-email" className="form-input" type="email" value={email} onChange={event => setEmail(event.target.value)} required autoComplete="email" />
            </label>
            {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
            {message && <p className="auth-message auth-message--success" role="status">{message}</p>}
            <button className="btn btn-primary w-full btn-lg" type="submit" disabled={submitting}>
              {submitting ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
          <p className="text-center mt-6 text-sm"><Link to="/login">Back to sign in</Link></p>
        </div>
      </section>
    </AuthPageLayout>
  );
}
