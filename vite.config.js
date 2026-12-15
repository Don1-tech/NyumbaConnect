const { defineConfig } = require('vite');
const path = require('path');

module.exports = defineConfig({
  plugins: [{
    name: 'nyumbaconnect-public-routes',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const requestUrl = new URL(req.url || '/', 'http://localhost');
        const path = requestUrl.pathname.replace(/\/+$/, '') || '/';
        const routes = {
          '/discover': '/browse.html',
          '/rent': '/browse.html?purpose=rent',
          '/buy': '/browse.html?purpose=sale',
          '/login': '/auth/login.html',
          '/register': '/auth/register.html'
        };
        if (path === '/how-it-works' || path === '/how-it-works.html') {
          res.writeHead(302, { Location: `/${requestUrl.search}#how-it-works` });
          res.end();
          return;
        }
        if (routes[path]) {
          res.writeHead(302, { Location: routes[path] + requestUrl.search });
          res.end();
          return;
        }
        next();
      });
    }
  }],
  server: {
    proxy: {
      '/api': {
        target: 'https://nyumbaconnect-tkd1.onrender.com',
        changeOrigin: true
      },
      '/uploads': {
        target: 'https://nyumbaconnect-tkd1.onrender.com',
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
        verifyEmail: path.resolve(__dirname, 'auth/verify-email.html')
      }
    }
  }
});
