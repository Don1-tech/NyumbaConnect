/**
 * Authentication - JWT via backend API
 */
const Auth = {
  getToken() {
    return API.getToken();
  },

  getCachedUser() {
    try {
      const raw = localStorage.getItem(CONFIG.USER_KEY) || sessionStorage.getItem(CONFIG.USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  setCachedUser(user) {
    localStorage.removeItem(CONFIG.USER_KEY);
    sessionStorage.removeItem(CONFIG.USER_KEY);
    if (!user) return;
    const storage = localStorage.getItem(CONFIG.TOKEN_KEY) ? localStorage : sessionStorage;
    storage.setItem(CONFIG.USER_KEY, JSON.stringify(user));
  },

  isLoggedIn() {
    return !!this.getToken();
  },

  getCurrentUser() {
    return this.getCachedUser();
  },

  hasRole(...roles) {
    const user = this.getCurrentUser();
    return user && roles.includes(user.role);
  },

  async refreshMe() {
    const data = await API.get('/auth/me');
    this.setCachedUser(data.user);
    this._subscription = data.subscription;
    return data;
  },

  isSubscriptionActive() {
    const user = this.getCurrentUser();
    if (!user) return false;
    if (user.role === 'admin' || user.role === 'seeker') return true;

    if (!this._subscription ||
        !['active', 'trial_active', 'overdue'].includes(this._subscription.status)) {
      return false;
    }

    const expiresAt = this._subscription.status === 'trial_active'
      ? this._subscription.trialExpiresAt
      : this._subscription.expiresAt;

    return !!expiresAt && new Date(expiresAt) > new Date();
  },

  getSubscriptionStatus() {
    const sub = this._subscription;
    if (!sub) return { status: 'none', expiresAt: null, daysLeft: 0 };

    const expiresAt = sub.status === 'trial_active' ? sub.trialExpiresAt : sub.expiresAt;
    const expiry = new Date(expiresAt);
    const daysLeft = Math.ceil((expiry - new Date()) / 86400000);

    if (expiry <= new Date()) return { status: 'expired', expiresAt, daysLeft: 0 };
    if (sub.status === 'trial_active' || sub.status === 'overdue') {
      return { status: sub.status, expiresAt, daysLeft };
    }
    if (daysLeft <= 5) return { status: 'expiring', expiresAt, daysLeft };

    return { status: 'active', expiresAt, daysLeft };
  },

  async register(data) {
    const response = await API.post('/auth/register', data);

    if (!response.user) {
      throw new Error('Account creation did not return a user profile.');
    }
    return response;
  },

  setButtonLoading(button, loading, idleLabel, statusLabel = 'Working') {
    if (!button) return;

    if (loading) {
      if (!button.dataset.authIdleLabel) {
        button.dataset.authIdleLabel = idleLabel || button.textContent.trim();
      }
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      const indicator = document.createElement('span');
      indicator.className = 'auth-loading-dots';
      indicator.setAttribute('role', 'status');
      indicator.setAttribute('aria-label', statusLabel);
      for (let index = 0; index < 3; index += 1) {
        const dot = document.createElement('i');
        dot.setAttribute('aria-hidden', 'true');
        indicator.appendChild(dot);
      }
      button.replaceChildren(indicator);
      return;
    }

    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = idleLabel || button.dataset.authIdleLabel || button.textContent.trim();
    delete button.dataset.authIdleLabel;
  },

  async login(email, password, remember = true) {
    const response = await API.post('/auth/login', { email, password });
    if (!response.user || !response.accessToken || !response.refreshToken) {
      throw new Error('Sign-in did not return a valid session. Please try again.');
    }

    API.setToken(response.accessToken, remember);
    API.setRefreshToken(response.refreshToken, remember);
    this.setCachedUser(response.user);

    try {
      await this.refreshMe();
    } catch (_) {}

    return response.user;
  },

  async loginWithGoogle(credential) {
    const response = await API.post('/auth/google/login', { credential });
    if (!response.user || !response.accessToken || !response.refreshToken) {
      throw new Error('Google sign-in did not return a valid session. Please try again.');
    }

    API.setToken(response.accessToken);
    API.setRefreshToken(response.refreshToken, true);
    this.setCachedUser(response.user);

    try {
      await this.refreshMe();
    } catch (_) {}

    return response.user;
  },

  async logout() {
    try {
      await API.post('/auth/logout', {});
    } catch (_) {}

    API.setToken(null);
    this.setCachedUser(null);
    this._subscription = null;
    window.location.href = '/index.html';
  },

  requireAuth(...roles) {
    if (!this.isLoggedIn()) {
      window.location.href = '/auth/login.html?redirect=' +
        encodeURIComponent(window.location.pathname + window.location.search);
      return false;
    }

    if (roles.length && !this.hasRole(...roles)) {
      Utils.toast('You do not have permission to access this page.', 'error');
      const user = this.getCurrentUser();
      const destination = user?.role === 'admin'
        ? '/admin/dashboard.html'
        : user?.role === 'landlord'
          ? '/landlord/dashboard.html'
          : '/user/dashboard.html';
      window.location.href = destination;
      return false;
    }

    return true;
  },

  requireSubscription() {
    if (!this.isSubscriptionActive()) {
      Utils.toast('An active subscription is required.', 'warning');

      const user = this.getCurrentUser();
      if (user?.role === 'landlord') {
        window.location.href = '/landlord/subscription.html';
      } else {
        window.location.href = '/user/subscription.html';
      }

      return false;
    }

    return true;
  },

  async activateSubscription(phone, category) {
    return API.post('/subscriptions/checkout', {
      phone,
      category,
      method: 'mpesa'
    });
  },

  async init() {
    if (!this.getToken()) return null;

    try {
      return await this.refreshMe();
    } catch (error) {
      if (error.status === 401) {
        API.setToken(null);
        this.setCachedUser(null);
      }
      return null;
    }
  }
};

if (typeof window !== 'undefined' && Auth.getToken()) {
  Auth.init().catch(() => {});
}
