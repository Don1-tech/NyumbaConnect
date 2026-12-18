import React from 'react';
import './home-loading-screen.css';

export default function HomeLoadingScreen({ exiting = false }) {
  return (
    <div
      className={`home-loading-screen${exiting ? ' is-exiting' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="PropertyConnect is opening"
    >
      <div className="home-loader-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
