import React from 'react';

export default function AuthBrandPanel() {
  return (
    <aside className="auth-brand-panel">
      <div className="auth-brand-panel__copy">
        <span className="auth-eyebrow">YOUR PROPERTY JOURNEY, CONNECTED</span>
        <h2>Find your place.<br />Connect with opportunity.</h2>
        <p>Discover properties, connect with trusted owners and agents, and manage your property journey through one seamless platform.</p>
      </div>
      <div className="auth-brand-panel__visual" role="img" aria-label="A contemporary home in Kenya">
        <div className="auth-brand-panel__visual-caption">
          <span>HOME IS CLOSER THAN YOU THINK</span><span className="auth-brand-panel__visual-dot" />
        </div>
      </div>
      <p className="auth-brand-panel__trust">Your next home. Your next investment. One trusted connection.</p>
    </aside>
  );
}
