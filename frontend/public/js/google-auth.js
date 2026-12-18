(function (root) {
  let googleScript;

  function loadGoogleScript() {
    if (root.google?.accounts?.id) return Promise.resolve();
    if (googleScript) return googleScript;

    googleScript = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => root.google?.accounts?.id
        ? resolve()
        : reject(new Error('Google sign-in did not initialise.'));
      script.onerror = () => reject(new Error('Google sign-in could not be loaded.'));
      document.head.appendChild(script);
    });
    return googleScript;
  }

  function readProfile(credential) {
    try {
      const encoded = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
      const payload = JSON.parse(new TextDecoder().decode(bytes));
      return {
        name: typeof payload.name === 'string' ? payload.name : '',
        email: typeof payload.email === 'string' ? payload.email : ''
      };
    } catch {
      return null;
    }
  }

  async function mount(container, status, onCredential) {
    if (!container || typeof onCredential !== 'function') return;
    container.replaceChildren();

    function appendDisabledButton(label) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'google-auth-button';
      button.disabled = true;
      button.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.63-.06-1.23-.16-1.8H9v3.4h4.84a4.14 4.14 0 0 1-1.8 2.72v2.22h2.92c1.71-1.57 2.68-3.89 2.68-6.54Z"/>
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.22c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.29A9 9 0 0 0 9 18Z"/>
          <path fill="#FBBC05" d="M3.97 10.75A5.4 5.4 0 0 1 3.69 9c0-.61.1-1.2.28-1.75V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.04l3.01-2.29Z"/>
          <path fill="#EA4335" d="M9 3.54c1.32 0 2.5.45 3.44 1.35l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .96 4.96l3.01 2.29C4.68 5.12 6.66 3.54 9 3.54Z"/>
        </svg><span>${label}</span>`;
      container.appendChild(button);
    }

    try {
      const config = await API.get('/auth/google/config');
      if (!config.enabled || !config.clientId) {
        appendDisabledButton('Continue with Google');
        if (status) status.textContent = 'Google sign-in is unavailable until a Google OAuth client ID is configured.';
        return;
      }

      await loadGoogleScript();
      root.google.accounts.id.initialize({
        client_id: config.clientId,
        ux_mode: 'popup',
        auto_select: false,
        callback: result => {
          if (!result?.credential) {
            if (status) status.textContent = 'Google did not return a sign-in credential. Please try again.';
            return;
          }
          onCredential(result.credential);
        }
      });
      root.google.accounts.id.renderButton(container, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: Math.min(400, Math.max(240, Math.floor(container.getBoundingClientRect().width)))
      });
      if (status) status.textContent = 'Close the Google window to cancel and use email instead.';
    } catch (error) {
      if (status) {
        status.textContent = /internal server error/i.test(error.message || '')
          ? 'Google sign-in is temporarily unavailable. Please use email and password or try again later.'
          : error.message || 'Google sign-in is unavailable. Please use email and password instead.';
      }
      appendDisabledButton('Continue with Google');
    }
  }

  root.GoogleAuth = { mount, readProfile };
})(window);
