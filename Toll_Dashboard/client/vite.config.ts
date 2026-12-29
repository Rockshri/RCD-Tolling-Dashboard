import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
  build: {
    // Hidden source maps — useful for Sentry upload once that lands, but
    // never served from production (Nginx returns 404 for *.map, CR §4.2).
    sourcemap: 'hidden',
    // Split the biggest third-party deps into their own chunks so the
    // initial entry bundle shrinks and each library has its own long-
    // lived cache entry. Lazy-loaded page chunks (see main.tsx) are
    // produced automatically by Rollup for every dynamic import().
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@reduxjs/toolkit') || id.includes('react-redux')) return 'vendor-redux';
          if (id.includes('react-router')) return 'vendor-router';
          if (id.includes('motion')) return 'vendor-motion';
          if (id.includes('lucide-react')) return 'vendor-icons';
          // Match the package root only (node_modules/react/, node_modules/
          // react-dom/, node_modules/scheduler/) so react-redux, react-router
          // and other `react-*` packages aren't swept into vendor-react.
          if (
            /node_modules[/\\]react[/\\]/.test(id)
            || /node_modules[/\\]react-dom[/\\]/.test(id)
            || /node_modules[/\\]scheduler[/\\]/.test(id)
          ) {
            return 'vendor-react';
          }
          return 'vendor';
        },
      },
    },
    // Raise the warning threshold slightly since the main chunk is now
    // only the app shell — anything above this cap is still worth a look.
    chunkSizeWarningLimit: 600,
  },
});
