/**
 * API client — talks to Express backend
 */
const API = {
  getToken() {
    return localStorage.getItem(CONFIG.TOKEN_KEY) || sessionStorage.getItem(CONFIG.TOKEN_KEY);
  },

  setToken(token, remember = true) {
    localStorage.removeItem(CONFIG.TOKEN_KEY);
    sessionStorage.removeItem(CONFIG.TOKEN_KEY);
    if (!token) return;
    (remember ? localStorage : sessionStorage).setItem(CONFIG.TOKEN_KEY, token);
  },

  async request(path, options = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    const token = this.getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    const res = await fetch(CONFIG.API_BASE + path, {
      ...options,
      headers: options.body instanceof FormData
        ? (token ? { Authorization: 'Bearer ' + token } : {})
        : headers,
      body: options.body instanceof FormData ? options.body
        : options.body != null ? JSON.stringify(options.body) : undefined
    });

    let data = null;
    const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }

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
