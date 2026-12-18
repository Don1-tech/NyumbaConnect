const configuredApiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export const API_BASE_URL = configuredApiBaseUrl || window.location.origin;

export function apiUrl(path) {
  return `${API_BASE_URL}/api${path.startsWith('/') ? path : `/${path}`}`;
}

export function apiAssetUrl(value) {
  if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|data:)/i.test(value)) return value;
  return value.startsWith('/uploads/') ? `${API_BASE_URL}${value}` : value;
}
