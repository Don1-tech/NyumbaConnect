import React from 'react';
import { Link } from 'react-router-dom';

function HomeMark() {
  return (
    <span className="auth-header__mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7" />
      </svg>
    </span>
  );
}

export default function AuthHeader({ currentPage }) {
  return (
    <header className="auth-header">
      <div className="auth-header__inner">
        <Link className="auth-header__brand" to="/" aria-label="PropertyConnect homepage">
          <HomeMark />
          <span>Property<span className="auth-header__brand-accent">Connect</span></span>
        </Link>
        <nav className="auth-header__nav" aria-label="Main navigation">
          <Link className="auth-header__home" to="/">Home</Link>
          <Link to="/login" aria-current={currentPage === 'login' ? 'page' : undefined}>Sign In</Link>
          <Link className="auth-header__signup" to="/register" aria-current={currentPage === 'register' ? 'page' : undefined}>Sign Up</Link>
        </nav>
      </div>
    </header>
  );
}
