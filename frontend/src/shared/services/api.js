import { apiUrl } from './config.js';

export async function apiRequest(path, options = {}) {
  const ACCESS_KEY = 'pc_access_token';
  const REFRESH_KEY = 'pc_refresh_token';
  const USER_KEY = 'pc_cached_user';

  function getStorage(key) {
    return localStorage.getItem(key) ? localStorage : sessionStorage;
  }

  function getToken(key) {
    return localStorage.getItem(key) || sessionStorage.getItem(key);
  }

  function clearSession() {
    [localStorage, sessionStorage].forEach(storage => {
      [ACCESS_KEY, REFRESH_KEY, USER_KEY].forEach(key => storage.removeItem(key));
    });
  }

  async function performRequest(retryWithRefreshedToken) {
    const token = getToken(ACCESS_KEY);
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(apiUrl(path), {
      ...options,
      headers,
      credentials: 'include',
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const text = await response.text();
    const contentType = response.headers?.get ? (response.headers.get('content-type') || '').toLowerCase() : '';
    const isJson = contentType.includes('application/json') || contentType.includes('+json');
    let data = null;
    if (text.trim()) {
      if (isJson) {
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error('The server returned an invalid response.');
        }
      } else if (response.ok) {
        throw new Error('The server returned a non-JSON response.');
      }
    } else if (response.ok && response.status !== 204) {
      throw new Error('The server returned an empty response.');
    }

    if (response.status === 401 && retryWithRefreshedToken &&
        !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
      const refreshToken = getToken(REFRESH_KEY);
      if (refreshToken) {
        const refreshResponse = await fetch(apiUrl('/auth/refresh'), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken })
        });
        if (refreshResponse.ok) {
          const refreshText = await refreshResponse.text();
          const refreshType = refreshResponse.headers?.get ? (refreshResponse.headers.get('content-type') || '') : 'application/json';
          let session = {};
          if (refreshText && (refreshType.includes('application/json') || refreshType.includes('+json'))) {
            try { session = JSON.parse(refreshText); } catch { session = {}; }
          }
          if (!session.accessToken) {
            clearSession();
            throw new Error('Your session could not be refreshed. Please sign in again.');
          }
          const storage = getStorage(REFRESH_KEY);
          storage.setItem(ACCESS_KEY, session.accessToken);
          storage.setItem(REFRESH_KEY, session.refreshToken);
          storage.setItem(USER_KEY, JSON.stringify(session.user));
          return performRequest(false);
        }
      }
      clearSession();
    }

    if (!response.ok) {
      const error = new Error(data.error?.message || 'The request could not be completed.');
      error.status = response.status;
      error.code = data.error?.code;
      throw error;
    }
    return data;
  }

  return performRequest(true);
}
