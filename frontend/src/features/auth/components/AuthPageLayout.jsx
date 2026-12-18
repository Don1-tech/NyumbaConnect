import React, { useEffect } from 'react';
import AuthHeader from './AuthHeader.jsx';
import '../../../../css/auth.css';
import '../../../../css/auth-feedback.css';

export default function AuthPageLayout({ currentPage, className = '', children }) {
  useEffect(() => {
    document.body.classList.add('public-auth-page');
    return () => document.body.classList.remove('public-auth-page');
  }, []);

  return (
    <>
      <AuthHeader currentPage={currentPage} />
      <main className={`auth-layout ${className}`.trim()}>{children}</main>
    </>
  );
}
