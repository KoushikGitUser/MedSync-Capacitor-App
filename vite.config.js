import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import path from 'path';

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    command !== 'serve' && basicSsl(),
    // During dev the Vite import-analysis plugin tries to resolve every dynamic
    // import, including ones that are intentionally absent (Capacitor community
    // plugins resolved at runtime by the native layer).  Provide a no-op stub so
    // the dev server doesn't throw.  The production build still marks the real
    // package as external via rollupOptions below.
    command === 'serve' && {
      name: 'capacitor-community-stub',
      resolveId(id) {
        if (id === '@capacitor-community/bluetooth-serial') {
          return '\0cap-bt-stub';
        }
      },
      load(id) {
        if (id === '\0cap-bt-stub') {
          return 'export default {}; export const BluetoothSerial = null;';
        }
      },
    },
  ].filter(Boolean),
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    rollupOptions: {
      // Capacitor community plugins are resolved at runtime by the Capacitor runtime.
      // They are not installed as npm packages and must not be bundled.
      external: ['@capacitor-community/bluetooth-serial'],
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-state': ['zustand'],
          'vendor-i18n': ['i18next', 'react-i18next'],
          'vendor-capacitor': ['@capacitor/core'],
          'vendor-date': ['date-fns'],
        },
      },
    },
    // Strip console.* and debugger statements from production bundle
    esbuild: {
      drop: ['console', 'debugger'],
    },
  },
}));
