const { defineConfig, loadEnv } = require('vite');
const path = require('path');

module.exports = defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiBaseUrl = JSON.stringify((env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, ''));
  const proxyTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:3000';

  return {
    plugins: [{
      name: 'propertyconnect-public-routes',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const requestUrl = new URL(req.url || '/', 'http://localhost');
          const route = requestUrl.pathname.replace(/\/+$/, '') || '/';
          const routes = {
            '/discover': '/browse.html',
            '/rent': '/browse.html?purpose=rent',
            '/buy': '/browse.html?purpose=sale',
            '/login': '/auth/login.html',
            '/register': '/auth/register.html'
          };
          if (route === '/how-it-works' || route === '/how-it-works.html') {
            res.writeHead(302, { Location: `/${requestUrl.search}#how-it-works` });
            res.end();
            return;
          }
          if (routes[route]) {
            const destination = new URL(routes[route], 'http://localhost');
            new URLSearchParams(requestUrl.search).forEach((value, key) => {
              destination.searchParams.set(key, value);
            });
            res.writeHead(302, {
              Location: `${destination.pathname}${destination.search}${destination.hash}`
            });
            res.end();
            return;
          }
          next();
        });
      },
      transformIndexHtml(html) {
        return html.replace('<head>', `<head><script>window.__PROPERTYCONNECT_API_BASE_URL__=${apiBaseUrl};</script>`);
      }
    }],
  server: {
    proxy: {
      '/api': {
        target: proxyTarget,
        changeOrigin: true
      },
      '/uploads': {
        target: proxyTarget,
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'index.html'),
        about: path.resolve(__dirname, 'about.html'),
        browse: path.resolve(__dirname, 'browse.html'),
        contact: path.resolve(__dirname, 'contact.html'),
        help: path.resolve(__dirname, 'help.html'),
        privacy: path.resolve(__dirname, 'privacy.html'),
        propertyDetails: path.resolve(__dirname, 'property-details.html'),
        terms: path.resolve(__dirname, 'terms.html'),
        login: path.resolve(__dirname, 'auth/login.html'),
        register: path.resolve(__dirname, 'auth/register.html'),
        forgotPassword: path.resolve(__dirname, 'auth/forgot-password.html'),
        resetPassword: path.resolve(__dirname, 'auth/reset-password.html'),
        verifyEmail: path.resolve(__dirname, 'auth/verify-email.html'),
        userDashboard: path.resolve(__dirname, 'user/dashboard.html'),
        userFavourites: path.resolve(__dirname, 'user/favourites.html'),
        userSubscription: path.resolve(__dirname, 'user/subscription.html'),
        landlordDashboard: path.resolve(__dirname, 'landlord/dashboard.html'),
        landlordListings: path.resolve(__dirname, 'landlord/listings.html'),
        landlordAddProperty: path.resolve(__dirname, 'landlord/add-property.html'),
        landlordEnquiries: path.resolve(__dirname, 'landlord/enquiries.html'),
        landlordProfile: path.resolve(__dirname, 'landlord/profile.html'),
        landlordSubscription: path.resolve(__dirname, 'landlord/subscription.html'),
        adminDashboard: path.resolve(__dirname, 'admin/dashboard.html')
      }
    }
  }
  };
});
