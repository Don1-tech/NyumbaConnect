import React, { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../../shared/services/api.js';
import LoadingDots from './LoadingDots.jsx';

export default function GoogleAuthButton({
  onCredential,
  text = 'Continue with Google',
  disabled = false,
  loading = false
}) {
  const containerRef = useRef(null);
  const onCredentialRef = useRef(onCredential);
  const [status, setStatus] = useState('');
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let cancelled = false;

    async function initialise() {
      try {
        const config = await apiRequest('/auth/google/config');
        if (!config.enabled || !config.clientId) {
          if (!cancelled) {
            setConfigured(false);
            setStatus('Google sign-in is unavailable until a Google OAuth client ID is configured.');
          }
          return;
        }

        if (!window.google?.accounts?.id) {
          await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.onload = resolve;
            script.onerror = () => reject(new Error('Google sign-in could not be loaded.'));
            document.head.appendChild(script);
          });
        }
        if (cancelled) return;

        window.google.accounts.id.initialize({
          client_id: config.clientId,
          ux_mode: 'popup',
          callback: result => {
            if (result?.credential) onCredentialRef.current(result.credential);
            else setStatus('Google did not return a credential. Please try again.');
          }
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: Math.min(400, Math.max(240, containerRef.current.clientWidth || 320))
        });
      } catch (error) {
        if (!cancelled) {
          setConfigured(false);
          setStatus(/internal server error/i.test(error.message || '')
            ? 'Google sign-in is temporarily unavailable. Please use email and password or try again later.'
            : error.message || 'Google sign-in is unavailable. Please use email and password instead.');
        }
      }
    }

    initialise();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="google-auth-slot" aria-disabled={disabled || loading}>
      {configured ? <div ref={containerRef} /> : (
        <button type="button" className="google-auth-button" disabled={disabled || loading || !configured}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path fill="#4285F4" d="M17.64 9.2c0-.63-.06-1.23-.16-1.8H9v3.4h4.84a4.14 4.14 0 0 1-1.8 2.72v2.22h2.92c1.71-1.57 2.68-3.89 2.68-6.54Z"/>
            <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.22c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.29A9 9 0 0 0 9 18Z"/>
            <path fill="#FBBC05" d="M3.97 10.75A5.4 5.4 0 0 1 3.69 9c0-.61.1-1.2.28-1.75V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.04l3.01-2.29Z"/>
            <path fill="#EA4335" d="M9 3.54c1.32 0 2.5.45 3.44 1.35l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .96 4.96l3.01 2.29C4.68 5.12 6.66 3.54 9 3.54Z"/>
          </svg>
          {text}
        </button>
      )}
      {loading && (
        <p className="google-auth-loading" role="status">
          <LoadingDots label="Connecting with Google" />
          <span>Connecting with Google</span>
        </p>
      )}
      {status && <p className="auth-message auth-message--info" role="status">{status}</p>}
    </div>
  );
}
