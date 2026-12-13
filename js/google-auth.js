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

    try {
      const response = await fetch('/api/auth/google/config');
      if (!response.ok) throw new Error('Google sign-in configuration could not be checked.');
      const config = await response.json();
      if (!config.enabled || !config.clientId) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'google-auth-button';
        button.disabled = true;
        button.textContent = 'Continue with Google';
        button.setAttribute('aria-describedby', status?.id || '');
        container.appendChild(button);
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
      if (status) status.textContent = error.message;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'google-auth-button';
      button.disabled = true;
      button.textContent = 'Continue with Google';
      container.appendChild(button);
    }
  }

  root.GoogleAuth = { mount, readProfile };
})(window);
