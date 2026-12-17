import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // CSP font-src 'self' blocks data: URIs, so never inline small fonts.
  build: { assetsInlineLimit: 0, modulePreload: { polyfill: false } },
});
