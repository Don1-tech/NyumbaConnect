const { defineConfig } = require('vite');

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
    emptyOutDir: true
  }
});
