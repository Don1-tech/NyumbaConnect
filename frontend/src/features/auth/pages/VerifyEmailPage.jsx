import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../../shared/services/api';
import AuthBrandPanel from './AuthBrandPanel.jsx';
import AuthPageLayout from '../components/AuthPageLayout.jsx';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState('verifying');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const token = params.get('token');
    if (!token) {
      setStatus('waiting');
      return;
    }
    apiRequest('/auth/verify-email', { method: 'POST', body: { token } })
      .then(response => { setStatus('success'); setMessage(response.message); })
      .catch(error => { setStatus('error'); setMessage(error.message); });
  }, [params]);

  return (
    <AuthPageLayout currentPage="login">
      <AuthBrandPanel />
      <section className="auth-main">
        <div className="auth-card">
          <h1>Email verification</h1>
          {status === 'verifying' && <p className="subtitle">Verifying your email address…</p>}
          {status === 'waiting' && <p className="subtitle">Open the verification link sent to your email address.</p>}
          {status === 'success' && <p className="auth-message auth-message--success" role="status">{message}</p>}
          {status === 'error' && <p className="auth-message auth-message--error" role="alert">{message}</p>}
          <p className="text-center mt-6 text-sm"><Link to="/login">Continue to sign in</Link></p>
        </div>
      </section>
    </AuthPageLayout>
  );
}
