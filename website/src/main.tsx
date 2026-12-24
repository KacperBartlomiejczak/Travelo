import '@fontsource-variable/manrope';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';

import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';

import { App } from './App';
import { isLang } from './i18n';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

// The prerendered page carries its language in <html lang>; the dev server serves the Polish template.
const htmlLang = document.documentElement.lang;
const app = (
  <StrictMode>
    <App lang={isLang(htmlLang) ? htmlLang : 'pl'} />
  </StrictMode>
);

if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);
