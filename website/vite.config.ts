import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { LEGAL_CSS, legalPlugin } from './src/legal/plugin';

export default defineConfig({
  plugins: [react(), legalPlugin(fileURLToPath(new URL('../docs/legal', import.meta.url)))],
  // CSP font-src 'self' blocks data: URIs, so never inline small fonts.
  build: {
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    // legal.css is an extra entry so the static legal pages can link a hashed stylesheet.
    rollupOptions: { input: { main: 'index.html', legal: LEGAL_CSS } },
  },
});
