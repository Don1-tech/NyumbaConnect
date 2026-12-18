/**
 * API client — talks to Express backend
 */
const API = {
  resolveAssetUrl(value) {
    if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|data:)/i.test(value)) return value;
    return value.startsWith('/uploads/')
      ? CONFIG.API_BASE.replace(/\/api\/?$/, '') + value
      : value;
  },

  getToken() {
    return localStorage.getItem(CONFIG.TOKEN_KEY) || sessionStorage.getItem(CONFIG.TOKEN_KEY);
  },

  setToken(token, remember = true) {
    localStorage.removeItem(CONFIG.TOKEN_KEY);
    sessionStorage.removeItem(CONFIG.TOKEN_KEY);
    if (!token) {
      localStorage.removeItem(CONFIG.REFRESH_TOKEN_KEY);
      sessionStorage.removeItem(CONFIG.REFRESH_TOKEN_KEY);
      return;
    }
    (remember ? localStorage : sessionStorage).setItem(CONFIG.TOKEN_KEY, token);
  },

  getRefreshToken() {
    return localStorage.getItem(CONFIG.REFRESH_TOKEN_KEY) || sessionStorage.getItem(CONFIG.REFRESH_TOKEN_KEY);
  },

  setRefreshToken(token, remember) {
    localStorage.removeItem(CONFIG.REFRESH_TOKEN_KEY);
    sessionStorage.removeItem(CONFIG.REFRESH_TOKEN_KEY);
    if (!token) return;
    const persistent = remember === undefined
      ? !!localStorage.getItem(CONFIG.TOKEN_KEY)
      : remember;
    (persistent ? localStorage : sessionStorage).setItem(CONFIG.REFRESH_TOKEN_KEY, token);
  },

  async request(path, options = {}) {
    const { skipAuthRefresh, ...requestOptions } = options;
    const headers = Object.assign({ 'Content-Type': 'application/json' }, requestOptions.headers || {});
    const token = this.getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    let res;
    try {
      res = await fetch(CONFIG.API_BASE + path, {
      ...requestOptions,
      credentials: 'include',
      headers: requestOptions.body instanceof FormData
        ? (token ? { Authorization: 'Bearer ' + token } : {})
        : headers,
      body: requestOptions.body instanceof FormData ? requestOptions.body
        : requestOptions.body != null ? JSON.stringify(requestOptions.body) : undefined
      });
    } catch {
      throw new Error('Unable to reach PropertyConnect. Check your connection and try again.');
    }

    let data = null;
    const text = await res.text();
    const contentType = res.headers?.get ? (res.headers.get('content-type') || '').toLowerCase() : '';
    const isJson = contentType.includes('application/json') || contentType.includes('+json');
    if (text.trim()) {
      if (isJson) {
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error('The server returned an invalid response.');
        }
      } else if (res.ok) {
        throw new Error('The server returned a non-JSON response.');
      }
    } else if (res.ok && res.status !== 204) {
      throw new Error('The server returned an empty response.');
    }

    const authEndpoint = /^\/auth\/(login|register|refresh|google\/login)/.test(path);
    if (res.status === 401 && !skipAuthRefresh && !authEndpoint && this.getRefreshToken()) {
      try {
        const remember = !!localStorage.getItem(CONFIG.TOKEN_KEY);
        const refreshed = await this.request('/auth/refresh', {
          method: 'POST',
          body: { refreshToken: this.getRefreshToken() },
          skipAuthRefresh: true
        });
        this.setToken(refreshed.accessToken, remember);
        this.setRefreshToken(refreshed.refreshToken, remember);
        if (window.Auth?.setCachedUser) window.Auth.setCachedUser(refreshed.user);
        return this.request(path, { ...requestOptions, skipAuthRefresh: true });
      } catch {
        this.setToken(null);
        localStorage.removeItem(CONFIG.USER_KEY);
        sessionStorage.removeItem(CONFIG.USER_KEY);
        if (!location.pathname.startsWith('/auth/')) {
          const target = location.pathname + location.search;
          location.assign('/auth/login.html?redirect=' + encodeURIComponent(target));
        }
      }
    }

    if (!res.ok) {
      const err = new Error(data?.error?.message || res.statusText || 'Request failed');
      err.status = res.status;
      err.code = data?.error?.code;
      err.payload = data;
      throw err;
    }
    return data;
  },

  get(path) { return this.request(path); },
  post(path, body) { return this.request(path, { method: 'POST', body }); },
  patch(path, body) { return this.request(path, { method: 'PATCH', body }); },
  del(path) { return this.request(path, { method: 'DELETE' }); }
};
