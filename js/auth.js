/**
 * Authentication - JWT via backend API
 */
const Auth = {
  getToken() {
    return API.getToken();
  },

  getCachedUser() {
    try {
      const raw = localStorage.getItem(CONFIG.USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  setCachedUser(user) {
    if (user) localStorage.setItem(CONFIG.USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(CONFIG.USER_KEY);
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

    // Password registration must wait for email verification.
    if (response.verificationRequired) {
      API.setToken(null);
      this.setCachedUser(null);
      this._subscription = null;

      return {
        verificationRequired: true,
        user: response.user,
        emailDelivery: response.emailDelivery || {
          configured: false,
          delivered: false
        }
      };
    }

    // Google registration remains automatically authenticated.
    if (!response.accessToken) {
      throw new Error('Registration response did not contain an access token.');
    }

    API.setToken(response.accessToken);
    this.setCachedUser(response.user);

    try {
      await this.refreshMe();
    } catch (_) {}

    return {
      verificationRequired: false,
      user: response.user
    };
  },

  async login(email, password, remember = true) {
    const response = await API.post('/auth/login', { email, password });

    API.setToken(response.accessToken, remember);
    this.setCachedUser(response.user);

    try {
      await this.refreshMe();
    } catch (_) {}

    return response.user;
  },

  async loginWithGoogle(credential) {
    const response = await API.post('/auth/google/login', { credential });

    API.setToken(response.accessToken);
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
      window.location.href = '/index.html';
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
