import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../../shared/services/api';
import AuthBrandPanel from './AuthBrandPanel.jsx';
import AuthPageLayout from '../components/AuthPageLayout.jsx';
import GoogleAuthButton from '../components/GoogleAuthButton.jsx';
import LoadingDots from '../components/LoadingDots.jsx';
import PasswordStrengthIndicator from '../components/PasswordStrengthIndicator.jsx';
import '../../../../js/password-strength.js';

export default function RegisterPage() {
  const [role, setRole] = useState('seeker');
  const [accountType, setAccountType] = useState('individual');
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [visibleConfirmPassword, setVisibleConfirmPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const passwordInputRef = useRef(null);
  const [form, setForm] = useState({
    fullName: '', email: '', phone: '', password: '', confirmPassword: '',
    businessName: '', location: '', preferredLocation: '', propertyInterest: 'rent',
    residentialAddress: '', identityType: 'national_id', identityNumber: '',
    termsAccepted: false
  });
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [completion, setCompletion] = useState(null);
  const submissionInProgress = useRef(false);
  const update = event => {
    const { name, value, checked, type } = event.target;
    setForm(current => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  async function submit(event) {
    event.preventDefault();
    if (submissionInProgress.current) return;
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (!globalThis.PasswordStrength.isValid(form.password)) {
      setError(globalThis.PasswordStrength.passwordPolicyMessage);
      passwordInputRef.current?.focus();
      return;
    }
    submissionInProgress.current = true;
    setSubmitting(true);
    try {
      const response = await apiRequest('/auth/register', {
        method: 'POST',
        body: { ...form, role, accountType, countyCode: '047', subCountyId: '04701' }
      });
      if (!response.user?.fullName || !response.user?.email) {
        throw new Error('The server did not return the registered account details. Please contact support before trying again.');
      }
      setCompletion({
        user: response.user,
        verificationRequired: response.verificationRequired === true,
        emailSent: response.emailSent === true
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      submissionInProgress.current = false;
      setSubmitting(false);
    }
  }

  async function googleRegister(credential) {
    if (submissionInProgress.current) return;
    submissionInProgress.current = true;
    setError('');
    setGoogleSubmitting(true);
    setSubmitting(true);
    try {
      const response = await apiRequest('/auth/register', {
        method: 'POST',
        body: {
          googleCredential: credential,
          role,
          accountType,
          phone: form.phone,
          termsAccepted: form.termsAccepted,
          preferredLocation: form.preferredLocation,
          propertyInterest: form.propertyInterest,
          residentialAddress: form.residentialAddress,
          identityType: form.identityType,
          identityNumber: form.identityNumber,
          businessName: form.businessName,
          countyCode: '047',
          subCountyId: '04701'
        }
      });
      if (!response.user?.fullName || !response.user?.email) {
        throw new Error('The server did not return the registered account details. Please contact support before trying again.');
      }
      setCompletion({
        user: response.user,
        verificationRequired: response.verificationRequired === true,
        emailSent: response.emailSent === true
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      submissionInProgress.current = false;
      setGoogleSubmitting(false);
      setSubmitting(false);
    }
  }

  const verificationUrl = completion
    ? `/auth/verify-email.html?email=${encodeURIComponent(completion.user.email)}${completion.emailSent ? '' : '&delivery=failed'}`
    : '';
  const signInUrl = completion
    ? `/login?email=${encodeURIComponent(completion.user.email)}`
    : '';

  return (
    <AuthPageLayout currentPage="register" className="auth-layout--register">
      <AuthBrandPanel />
      <section className="auth-main">
        <div className="auth-card auth-card--register">
          {completion ? (
            <section className="auth-success-panel" role="status" aria-live="polite">
              <span className="auth-success-panel__mark" aria-hidden="true">✓</span>
              <h2>{completion.user.fullName}</h2>
              <p className="auth-success-panel__lead">Your account was created successfully.</p>
              {completion.verificationRequired ? (
                <>
                  <p>
                    {completion.emailSent
                      ? `A verification email was sent to ${completion.user.email}. Verify your address to complete account setup.`
                      : 'Email verification is required to complete account setup. We could not send the verification email; request another one below.'}
                  </p>
                  <Link className="btn btn-primary w-full" to={verificationUrl}>Continue to email verification</Link>
                </>
              ) : (
                <>
                  <p>You can now sign in to PropertyConnect.</p>
                  <Link className="btn btn-primary w-full" to={signInUrl}>Continue to sign in</Link>
                </>
              )}
            </section>
          ) : <>
          <h1>Create your account</h1>
          <p className="subtitle">Join PropertyConnect and get started on your property journey.</p>
          <form onSubmit={submit}>
            <div className="auth-role-selector" role="group" aria-label="Account type">
              <button type="button" className={role === 'seeker' ? 'active' : ''} aria-pressed={role === 'seeker'} onClick={() => setRole('seeker')}>I'm looking for a property</button>
              <button type="button" className={role === 'landlord' ? 'active' : ''} aria-pressed={role === 'landlord'} onClick={() => setRole('landlord')}>I'm a landlord or advertiser</button>
            </div>
            <div className="auth-grid">
              <label>Full name<input className="form-input" name="fullName" value={form.fullName} onChange={update} required /></label>
              <label>Email<input className="form-input" type="email" name="email" value={form.email} onChange={update} required /></label>
              <label>Phone<input className="form-input" name="phone" value={form.phone} onChange={update} required /></label>
              {role === 'seeker' && <>
                <label>Preferred location<input className="form-input" name="preferredLocation" value={form.preferredLocation} onChange={update} required /></label>
                <label>Property interest<select className="form-input" name="propertyInterest" value={form.propertyInterest} onChange={update}><option value="rent">Rent</option><option value="buy">Buy</option><option value="both">Both</option></select></label>
              </>}
              {role === 'landlord' && <label>Advertiser type<select className="form-input" value={accountType} onChange={event => setAccountType(event.target.value)}><option value="individual">Individual</option><option value="owner">Owner</option><option value="agent">Agent</option></select></label>}
              {role === 'landlord' && (accountType === 'agent' || form.businessName) && <label>Business name<input className="form-input" name="businessName" value={form.businessName} onChange={update} required={accountType === 'agent'} /></label>}
              {role === 'landlord' && <>
                <label>Residential address<input className="form-input" name="residentialAddress" value={form.residentialAddress} onChange={update} required /></label>
                <label>Identity type<select className="form-input" name="identityType" value={form.identityType} onChange={update}><option value="national_id">National ID</option><option value="passport">Passport</option></select></label>
                <label>Identity number<input className="form-input" name="identityNumber" value={form.identityNumber} onChange={update} required /></label>
              </>}
              <div className="auth-grid-field">
                <label className="form-label" htmlFor="register-password">Password</label>
                <span className="auth-password-field">
                  <input ref={passwordInputRef} id="register-password" className="form-input" type={visiblePassword ? 'text' : 'password'} name="password" value={form.password} onChange={update} onFocus={() => setPasswordFocused(true)} onBlur={() => setPasswordFocused(false)} required autoComplete="new-password" />
                  <button type="button" className="auth-password-toggle" onClick={() => { setVisiblePassword(value => !value); passwordInputRef.current?.focus(); }} aria-label={visiblePassword ? 'Hide password' : 'Show password'} aria-pressed={visiblePassword}>{visiblePassword ? 'Hide' : 'Show'}</button>
                </span>
                <PasswordStrengthIndicator password={form.password} visible={passwordFocused} />
              </div>
              <div className="auth-grid-field">
                <label className="form-label" htmlFor="register-confirm-password">Confirm password</label>
                <span className="auth-password-field">
                  <input id="register-confirm-password" className="form-input" type={visibleConfirmPassword ? 'text' : 'password'} name="confirmPassword" value={form.confirmPassword} onChange={update} required autoComplete="new-password" />
                  <button type="button" className="auth-password-toggle" onClick={() => setVisibleConfirmPassword(value => !value)} aria-label={visibleConfirmPassword ? 'Hide password' : 'Show password'} aria-pressed={visibleConfirmPassword}>{visibleConfirmPassword ? 'Hide' : 'Show'}</button>
                </span>
              </div>
            </div>
            <label className="form-check"><input type="checkbox" name="termsAccepted" checked={form.termsAccepted} onChange={update} required /> I accept the Terms and Privacy Policy</label>
            {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary w-full btn-lg auth-submit" disabled={submitting}>
              {submitting ? <LoadingDots label="Creating account" /> : 'Create account'}
            </button>
          </form>
          <div className="auth-divider"><span>or</span></div>
          <GoogleAuthButton onCredential={googleRegister} text="Register with Google" disabled={submitting} loading={googleSubmitting} />
          <p className="text-center mt-6 text-sm text-muted">Already have an account? <Link to="/login">Sign in</Link></p>
          </>}
        </div>
      </section>
    </AuthPageLayout>
  );
}
