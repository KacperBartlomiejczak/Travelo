import { renderToString } from 'react-dom/server';
import { App } from './App';
import { headTags } from './head';
import type { Lang } from './i18n';

export const render = (lang: Lang) => renderToString(<App lang={lang} />);

const ROOT = '<div id="root"></div>';
const HEAD = '<!--head-->';
const HTML_LANG = /<html lang="[^"]*"/;

// Puts the rendered app into the built index.html; replacer functions keep `$` in the text literal.
export function buildPage(template: string, lang: Lang): string {
  if (!template.includes(ROOT)) throw new Error(`Prerender: empty root marker ${ROOT} not found in the template`);
  if (!HTML_LANG.test(template)) throw new Error('Prerender: <html lang="…"> marker not found in the template');
  if (!template.includes(HEAD)) throw new Error(`Prerender: head marker ${HEAD} not found in the template`);
  const app = render(lang);
  return template.replace(ROOT, () => `<div id="root">${app}</div>`).replace(HEAD, () => headTags(lang)).replace(HTML_LANG, () => `<html lang="${lang}"`);
}
