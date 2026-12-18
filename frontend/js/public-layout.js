(function () {
  function setBrandMetadata() {
    const icons = [
      { rel: 'icon', href: '/favicon.ico', type: 'image/x-icon' },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'icon', href: '/favicon-32.png', type: 'image/png', sizes: '32x32' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png', sizes: '180x180' }
    ];

    icons.forEach(({ rel, href, type, sizes }) => {
      let link = document.head.querySelector(`link[rel="${rel}"][href="${href}"]`);
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        link.href = href;
        document.head.appendChild(link);
      }
      if (type) link.type = type;
      if (sizes) link.sizes = sizes;
    });

    let themeColor = document.head.querySelector('meta[name="theme-color"]');
    if (!themeColor) {
      themeColor = document.createElement('meta');
      themeColor.name = 'theme-color';
      document.head.appendChild(themeColor);
    }
    themeColor.content = '#2f6b4f';
  }

  setBrandMetadata();

  const links = [
    { label: 'Home', href: '/', key: 'home' },
    { label: 'Discover', href: '/discover', key: 'discover' },
    { label: 'Rent', href: '/rent', key: 'rent' },
    { label: 'Buy', href: '/buy', key: 'buy' }
  ];

  function activeKey() {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const purpose = new URLSearchParams(window.location.search).get('purpose');
    if (path === '/' || path.endsWith('/index.html')) return 'home';
    if (path.endsWith('/browse.html')) {
      if (purpose === 'rent') return 'rent';
      if (purpose === 'sale') return 'buy';
      return 'discover';
    }
    return '';
  }

  function renderLinks(active) {
    return links.map(({ label, href, key }) => {
      const current = key === active;
      return `<a href="${href}"${current ? ' aria-current="page"' : ''}>${label}</a>`;
    }).join('');
  }

  function renderAuthLinks(currentPage, mobile) {
    return `
      <a href="/">Home</a>
      <a href="/login"${currentPage === 'login' ? ' aria-current="page"' : ''}>Sign In</a>
      <a class="${mobile ? 'nc-public-mobile-cta' : 'nc-public-cta'}" href="/register"${currentPage === 'register' ? ' aria-current="page"' : ''}>Sign Up</a>`;
  }

  function getAccountDestination() {
    try {
      const accessToken =
        localStorage.getItem('pc_access_token') || sessionStorage.getItem('pc_access_token') ||
        localStorage.getItem('nc_access_token') || sessionStorage.getItem('nc_access_token');
      if (!accessToken) return null;
      const user = JSON.parse(
        localStorage.getItem('pc_cached_user') || sessionStorage.getItem('pc_cached_user') ||
        localStorage.getItem('nc_user_cache') || sessionStorage.getItem('nc_user_cache') || 'null'
      );
      if (user?.role === 'landlord') return '/landlord/dashboard.html';
      if (user?.role === 'admin') return '/admin/dashboard.html';
      return user ? '/user/dashboard.html' : null;
    } catch (error) {
      console.error('Unable to read the cached PropertyConnect account.', error);
      return null;
    }
  }

  class NyumbaPublicNavbar extends HTMLElement {
    connectedCallback() {
      if (this.dataset.ready === 'true') return;
      this.dataset.ready = 'true';
      const active = activeKey();
      const accountDestination = getAccountDestination();
      const authHeader = this.hasAttribute('auth');
      const currentPage = this.getAttribute('current-page') || '';
      const desktopLinks = authHeader ? renderAuthLinks(currentPage, false) : renderLinks(active);
      const mobileLinks = authHeader ? renderAuthLinks(currentPage, true) : renderLinks(active);
      this.innerHTML = `
        <header class="nc-public-header${authHeader ? ' nc-public-header--auth' : ''}">
          <div class="nc-public-header__inner">
            <a class="nc-public-brand" href="/" aria-label="PropertyConnect home">
              <span class="nc-public-brand__mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9" /><path d="M9 21v-7h6v7" />
                </svg>
              </span>
              <span>Property<span class="nc-public-brand__accent">Connect</span></span>
            </a>
            <nav class="nc-public-desktop-nav" aria-label="Main navigation">${desktopLinks}</nav>
            ${authHeader ? '' : `<div class="nc-public-actions">
              <a class="nc-public-login" href="/login">Sign In</a>
              <a class="nc-public-cta" href="/register">Sign Up</a>
              ${accountDestination ? `<a class="nc-public-account" href="${accountDestination}">Dashboard</a><button class="nc-public-logout" type="button" data-public-logout>Log out</button>` : ''}
            </div>`}
            <button class="nc-public-menu-toggle" type="button" aria-label="Open navigation menu" aria-expanded="false" aria-controls="nc-public-mobile-nav">
              <svg class="nc-public-menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
            <nav class="nc-public-mobile-nav" id="nc-public-mobile-nav" aria-label="Mobile navigation" hidden>
              ${authHeader ? mobileLinks : `${renderLinks(active)}
                <a class="nc-public-mobile-login" href="/login">Sign In</a>
                <a class="nc-public-cta nc-public-mobile-cta" href="/register">Sign Up</a>
                ${accountDestination ? `<a href="${accountDestination}">Dashboard</a><button class="nc-public-mobile-logout" type="button" data-public-logout>Log out</button>` : ''}`}
            </nav>
          </div>
        </header>`;

      const toggle = this.querySelector('.nc-public-menu-toggle');
      const mobileNav = this.querySelector('.nc-public-mobile-nav');
      const mobileIcon = this.querySelector('.nc-public-menu-icon');
      const setMenuOpen = (open, returnFocus) => {
        mobileNav.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
        mobileIcon.innerHTML = open
          ? '<path d="m6 6 12 12M18 6 6 18" />'
          : '<path d="M4 7h16M4 12h16M4 17h16" />';
        if (open) mobileNav.querySelector('a')?.focus();
        else if (returnFocus) toggle.focus();
      };

      toggle.addEventListener('click', () => {
        setMenuOpen(toggle.getAttribute('aria-expanded') !== 'true', false);
      });
      mobileNav.addEventListener('click', event => {
        if (event.target.closest('a')) setMenuOpen(false, false);
      });
      this.querySelectorAll('[data-public-logout]').forEach(button => {
        button.addEventListener('click', () => {
          if (typeof Auth !== 'undefined') {
            Auth.logout();
            return;
          }
          ['pc_access_token', 'pc_refresh_token', 'pc_cached_user', 'nc_access_token', 'nc_refresh_token', 'nc_user_cache'].forEach(key => {
            localStorage.removeItem(key);
            sessionStorage.removeItem(key);
          });
          window.location.assign('/');
        });
      });
      this._onKeyDown = event => {
        if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
          setMenuOpen(false, true);
        }
      };
      this._onOutsideClick = event => {
        if (!this.contains(event.target) && toggle.getAttribute('aria-expanded') === 'true') {
          setMenuOpen(false, false);
        }
      };
      this._onResize = event => {
        if (event.matches) setMenuOpen(false, false);
      };
      this.addEventListener('keydown', this._onKeyDown);
      document.addEventListener('pointerdown', this._onOutsideClick);
      this._desktopMedia = window.matchMedia('(min-width: 1081px)');
      this._desktopMedia.addEventListener?.('change', this._onResize);
    }

    disconnectedCallback() {
      if (this._onKeyDown) this.removeEventListener('keydown', this._onKeyDown);
      if (this._onOutsideClick) document.removeEventListener('pointerdown', this._onOutsideClick);
      if (this._desktopMedia && this._onResize) this._desktopMedia.removeEventListener?.('change', this._onResize);
    }
  }

  class NyumbaPublicFooter extends HTMLElement {
    connectedCallback() {
      if (this.dataset.ready === 'true') return;
      this.dataset.ready = 'true';
      this.innerHTML = `
        <footer class="nc-public-footer">
          <div class="nc-public-footer__inner">
            <div class="nc-public-footer__grid">
              <section class="nc-public-footer__brand">
                <a class="nc-public-brand nc-public-brand--light" href="/" aria-label="PropertyConnect home">
                  <span class="nc-public-brand__mark" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                      <path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9" /><path d="M9 21v-7h6v7" />
                    </svg>
                  </span>
                  <span>Property<span class="nc-public-brand__accent">Connect</span></span>
                </a>
                <p>A Kenyan property marketplace for discovering places to rent or buy.</p>
              </section>
              <nav class="nc-public-footer__column" aria-label="Discover">
                <h2>Discover</h2>
                <a href="/discover">Discover properties</a>
                <a href="/rent">Rent</a>
                <a href="/buy">Buy</a>
                <a href="/discover">Explore locations</a>
              </nav>
              <nav class="nc-public-footer__column" aria-label="Platform">
                <h2>Platform</h2>
                <a href="/#how-it-works">How it works</a>
                <a href="/">Home</a>
                <a href="/register">Sign Up</a>
                <a href="/login">Sign In</a>
                <a href="/register?role=landlord">List a property</a>
              </nav>
              <nav class="nc-public-footer__column" aria-label="Information">
                <h2>Information</h2>
                <a href="/about.html">About</a>
                <a href="/contact.html">Contact</a>
                <a href="/privacy.html">Privacy policy</a>
                <a href="/terms.html">Terms and conditions</a>
                <a href="/help.html">Help and support</a>
              </nav>
            </div>
            <div class="nc-public-footer__bottom">
              <span>© <span data-current-year></span> PropertyConnect</span>
              <div><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/help.html">Support</a></div>
            </div>
          </div>
        </footer>`;
      this.querySelector('[data-current-year]').textContent = String(new Date().getFullYear());
    }
  }

  if (!customElements.get('nc-public-navbar')) customElements.define('nc-public-navbar', NyumbaPublicNavbar);
  if (!customElements.get('nc-public-footer')) customElements.define('nc-public-footer', NyumbaPublicFooter);
})();
