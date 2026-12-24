import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { LEGAL_CSS, legalPlugin } from './src/legal/plugin';

export default defineConfig(({ isSsrBuild }) => ({
  // The SSR build only renders the app to a string: no legal pages, no copy of public/.
  plugins: [react(), ...(isSsrBuild ? [] : [legalPlugin(fileURLToPath(new URL('../docs/legal', import.meta.url)))])],
  // CSP font-src 'self' blocks data: URIs, so never inline small fonts.
  build: {
    assetsInlineLimit: 0,
    copyPublicDir: !isSsrBuild,
    modulePreload: { polyfill: false },
    // legal.css is an extra entry so the static legal pages can link a hashed stylesheet.
    // The SSR build takes its entry from --ssr, so it skips this input.
    ...(isSsrBuild ? {} : { rollupOptions: { input: { main: 'index.html', legal: LEGAL_CSS } } }),
  },
}));
