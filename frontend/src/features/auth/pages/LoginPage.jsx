import React, { useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../../shared/services/api';
import { useAuth } from '../context/AuthContext.jsx';
import AuthBrandPanel from './AuthBrandPanel.jsx';
import AuthPageLayout from '../components/AuthPageLayout.jsx';
import GoogleAuthButton from '../components/GoogleAuthButton.jsx';
import LoadingDots from '../components/LoadingDots.jsx';

function destinationFor(user, requestedDestination) {
  if (requestedDestination) {
    try {
      const target = new URL(requestedDestination, window.location.origin);
      const isProtected = target.pathname.startsWith('/admin/') ||
        target.pathname.startsWith('/landlord/') ||
        target.pathname.startsWith('/user/');
      const roleCanAccessTarget =
        !isProtected ||
        (user.role === 'admin' && target.pathname.startsWith('/admin/')) ||
        (user.role === 'landlord' && target.pathname.startsWith('/landlord/')) ||
        (user.role === 'seeker' && target.pathname.startsWith('/user/'));
      if (target.origin === window.location.origin && roleCanAccessTarget) {
        return `${target.pathname}${target.search}${target.hash}`;
      }
    } catch {
      // Fall back to the canonical destination for this role.
    }
  }
  if (user.role === 'admin') return '/admin/dashboard';
  if (user.role === 'landlord') return '/landlord/dashboard';
  if (user.role === 'seeker') return '/user/dashboard';
  return '/';
}

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [shaking, setShaking] = useState(false);
  const submissionInProgress = useRef(false);
  const { saveSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function submit(event) {
    event.preventDefault();
    if (submissionInProgress.current) return;
    submissionInProgress.current = true;
    setError('');
    setVerificationRequired(false);
    setSubmitting(true);
    try {
      const response = await apiRequest('/auth/login', { method: 'POST', body: { email: email.trim(), password } });
      saveSession(response, remember);
      navigate(destinationFor(response.user, location.state?.redirect), { replace: true });
    } catch (requestError) {
      setError(requestError.message);
      setVerificationRequired(requestError.code === 'EMAIL_VERIFICATION_REQUIRED');
      if (requestError.status === 401 && requestError.code === 'UNAUTHORIZED') setShaking(true);
    } finally {
      submissionInProgress.current = false;
      setSubmitting(false);
    }
  }

  async function googleLogin(credential) {
    if (submissionInProgress.current) return;
    submissionInProgress.current = true;
    setError('');
    setVerificationRequired(false);
    setGoogleSubmitting(true);
    setSubmitting(true);
    try {
      const response = await apiRequest('/auth/google/login', {
        method: 'POST',
        body: { credential }
      });
      saveSession(response, remember);
      navigate(destinationFor(response.user, location.state?.redirect), { replace: true });
    } catch (requestError) {
      setError(requestError.message);
      setVerificationRequired(requestError.code === 'EMAIL_VERIFICATION_REQUIRED');
    } finally {
      submissionInProgress.current = false;
      setGoogleSubmitting(false);
      setSubmitting(false);
    }
  }

  return (
    <AuthPageLayout currentPage="login">
      <AuthBrandPanel />
      <section className="auth-main">
        <div className="auth-card auth-card--login">
          <h1>Welcome back</h1>
          <p className="subtitle">Sign in to continue to your PropertyConnect account.</p>
          <form onSubmit={submit}>
            <div
              className={`auth-credential-group${shaking ? ' is-shaking' : ''}`}
              onAnimationEnd={event => {
                if (event.target === event.currentTarget) setShaking(false);
              }}
            >
              <div className="form-group">
                <label className="form-label" htmlFor="email">Email address</label>
                <input id="email" className="form-input" type="email" value={email} onChange={event => setEmail(event.target.value)} required autoComplete="username" />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="password">Password</label>
                <div className="auth-password-field">
                  <input id="password" className="form-input" type={visible ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} required autoComplete="current-password" />
                  <button type="button" className="auth-password-toggle" onClick={() => setVisible(value => !value)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>
                    {visible ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
            </div>
            <div className="auth-login-options">
              <label className="form-check"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} /> Remember me</label>
              <Link to="/auth/forgot-password" className="text-sm">Forgot password?</Link>
            </div>
            {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
            {verificationRequired && (
              <Link className="auth-verification-link" to={`/auth/verify-email.html?email=${encodeURIComponent(email.trim())}&resend=1`}>
                Resend verification email
              </Link>
            )}
            <button type="submit" className="btn btn-primary w-full btn-lg auth-submit" disabled={submitting}>
              {submitting ? <LoadingDots label="Signing in" /> : 'Sign in'}
            </button>
          </form>
          <div className="auth-divider"><span>or</span></div>
          <GoogleAuthButton onCredential={googleLogin} disabled={submitting} loading={googleSubmitting} />
          <p className="text-center mt-6 text-sm text-muted">Don't have an account? <Link to="/register">Create an account</Link></p>
        </div>
      </section>
    </AuthPageLayout>
  );
}
