/**
 * Shared utility functions
 */

const Utils = {
  formatCurrency(amount, currency = CONFIG.CURRENCY) {
    if (amount == null || isNaN(amount)) return '—';
    return new Intl.NumberFormat(CONFIG.CURRENCY_LOCALE, {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  },

  formatNumber(n) {
    return new Intl.NumberFormat(CONFIG.CURRENCY_LOCALE).format(n);
  },

  formatDate(dateStr, opts = {}) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-KE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      ...opts
    });
  },

  formatRelativeTime(dateStr) {
    const d = new Date(dateStr);
    const now = new Date();
    const diff = now - d;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return this.formatDate(dateStr);
  },

  generateId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  },

  slugify(text) {
    return text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').trim();
  },

  escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
  },

  debounce(fn, wait = 300) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  },

  storage: {
    get(key, fallback = null) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      localStorage.removeItem(key);
    }
  },

  toast(message, type = 'info', duration = 4000) {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <div style="flex:1;font-size:14px;">${message}</div>
      <button class="toast-close" aria-label="Close">&times;</button>
    `;
    container.appendChild(toast);
    const close = () => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 200);
    };
    toast.querySelector('.toast-close').onclick = close;
    setTimeout(close, duration);
  },

  showLoader() {
    if (document.querySelector('.loader-overlay')) return;
    const el = document.createElement('div');
    el.className = 'loader-overlay';
    el.id = 'global-loader';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-label', 'Loading');
    el.innerHTML = `
      <div class="loader" aria-hidden="true">
        <span class="loader-dot"></span>
        <span class="loader-dot"></span>
        <span class="loader-dot"></span>
      </div>
    `;
    document.body.appendChild(el);
  },

  hideLoader() {
    const el = document.getElementById('global-loader');
    if (el) el.remove();
  },

  getPropertyTypeLabel(id) {
    const t = CONFIG.PROPERTY_TYPES.find(p => p.id === id);
    return t ? t.label : id;
  },

  getAmenityLabel(id) {
    const a = CONFIG.AMENITIES.find(x => x.id === id);
    return a ? a.label : id;
  },

  validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  },

  validatePhone(phone) {
    // Kenyan phone: +254... or 07... / 01...
    const cleaned = phone.replace(/\s|-/g, '');
    return /^(\+254|0)[17]\d{8}$/.test(cleaned) || /^(\+254|0)[17]\d{8}$/.test(cleaned);
  },

  resolveAssetUrl(value) {
    if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|data:)/i.test(value)) return value;
    return value.startsWith('/uploads/') ? API.resolveAssetUrl(value) : value;
  },

  normalizePhone(phone) {
    let p = phone.replace(/\s|-/g, '');
    if (p.startsWith('0')) p = '+254' + p.slice(1);
    if (!p.startsWith('+')) p = '+254' + p;
    return p;
  },

  // SVG icons helper
  icons: {
    home: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
    search: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>`,
    heart: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>`,
    user: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    bed: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 012 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>`,
    bath: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h16a1 1 0 011 1v3a4 4 0 01-4 4H7a4 4 0 01-4-4v-3a1 1 0 011-1z"/><path d="M6 12V5a2 2 0 012-2h3v2.25"/><path d="M4 21h16"/></svg>`,
    mapPin: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
    check: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`,
    chevronDown: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>`,
    x: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>`,
    menu: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h18M3 6h18M3 18h18"/></svg>`,
    plus: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>`,
    settings: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>`,
    bell: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>`,
    star: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    filter: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>`,
    eye: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
    building: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4"/><path d="M9 9v0M9 12v0M9 15v0M9 18v0"/></svg>`,
    phone: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"/><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"/></svg>`,
    mail: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`,
    calendar: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    shield: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    camera: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
    arrowLeft: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>`,
    logout: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`
  },

  renderPropertyCard(property, { isFavourite = false, showFav = true } = {}) {
    const propertyId = this.escapeHtml(property.id);
    const propertyTitle = this.escapeHtml(property.title);
    const sourceImage = property.coverImage || property.images?.[0];
    const imageUrl = sourceImage ? this.escapeHtml(this.resolveAssetUrl(sourceImage)) : '';
    const location = this.escapeHtml([property.estate, property.town, property.county].filter(Boolean).join(', '));
    const purpose = property.purpose === 'sale' ? 'For Sale' : property.purpose === 'short' ? 'Short Stay' : 'For Rent';
    const purposeClass = 'badge-primary';
    const priceLabel = property.purpose === 'sale'
      ? this.formatCurrency(property.price)
      : `${this.formatCurrency(property.price)}<span style="font-size:12px;font-weight:500;color:var(--gray-500)"> /mo</span>`;

    const beds = property.bedrooms != null ? `<span>${this.icons.bed} ${property.bedrooms === 0 ? 'Studio' : property.bedrooms}</span>` : '';
    const baths = property.bathrooms != null ? `<span>${this.icons.bath} ${property.bathrooms}</span>` : '';
    const size = property.size ? `<span>${this.formatNumber(property.size)} ${property.sizeUnit || 'sqft'}</span>` : '';

    return `
      <article class="property-card" data-id="${propertyId}">
        <div class="property-card-image${imageUrl ? '' : ' image-error'}">
        ${imageUrl ? `<img src="${imageUrl}" alt="${propertyTitle}" loading="lazy" onerror="this.parentElement.classList.add('image-error');this.remove()" />` : ''}
          <div class="property-card-badges">
            <span class="badge ${purposeClass}">${purpose}</span>
            ${property.verified ? '<span class="badge badge-success">Verified</span>' : ''}
            ${property.furnished ? '<span class="badge badge-gray">Furnished</span>' : ''}
          </div>
          ${showFav ? `
          <div class="property-card-actions">
            <button class="fav-btn ${isFavourite ? 'active' : ''}" data-fav="${propertyId}" aria-label="Save to favourites">
              ${this.icons.heart}
            </button>
          </div>` : ''}
        </div>
        <div class="property-card-body">
          <div class="property-card-price">${priceLabel}</div>
          <a href="/property-details.html?id=${encodeURIComponent(property.id)}" class="property-card-title">${propertyTitle}</a>
          <div class="property-card-location">${this.icons.mapPin} ${location}</div>
          <div class="property-card-meta">
            ${beds}${baths}${size}
            <span style="margin-left:auto;color:var(--gray-400)">${this.formatRelativeTime(property.createdAt)}</span>
          </div>
        </div>
      </article>
    `;
  }
};

document.addEventListener('click', event => {
  const toggle = event.target.closest('[data-mobile-menu-toggle]');
  if (toggle) {
    const nav = document.getElementById(toggle.getAttribute('aria-controls'));
    if (!nav) return;
    const isOpen = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(isOpen));
    toggle.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
    return;
  }

  if (event.target.closest('.mobile-nav a')) {
    document.querySelectorAll('[data-mobile-menu-toggle]').forEach(button => {
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-label', 'Open navigation menu');
    });
    document.querySelectorAll('.mobile-nav.open').forEach(nav => nav.classList.remove('open'));
  }
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  document.querySelectorAll('.mobile-nav.open').forEach(nav => nav.classList.remove('open'));
  document.querySelectorAll('[data-mobile-menu-toggle]').forEach(button => {
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', 'Open navigation menu');
  });
});

document.addEventListener('error', event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  const container = image.closest('.property-card-image, .property-gallery-main, .property-gallery-thumb');
  if (!container) return;
  image.hidden = true;
  container.classList.add('image-error');
}, true);