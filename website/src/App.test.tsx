import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { Header } from './sections/Header';
import { dicts } from './i18n';
import type { Lang } from './i18n/pickLang';

const ids = (html: string) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

describe.each(['pl', 'en'] as Lang[])('App (%s)', (lang) => {
  vi.stubGlobal('location', { search: `?lang=${lang}` });
  vi.stubGlobal('navigator', { languages: [lang] });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  const page = renderToStaticMarkup(<App />);

  it('renders #features once, between suggestions and pro, and no longer budget or street', () => {
    const all = ids(page);
    expect(all.filter((i) => i === 'features')).toHaveLength(1);
    expect(all).not.toContain('budget');
    expect(all).not.toContain('street');
    const at = (id: string) => page.indexOf(`id="${id}"`);
    expect(at('suggestions')).toBeGreaterThan(-1);
    expect(at('features')).toBeGreaterThan(at('suggestions'));
    expect(at('pro')).toBeGreaterThan(at('features'));
  });
  it('points every in-page link of the header to an id that exists', () => {
    const header = renderToStaticMarkup(<Header dict={dicts[lang]} />);
    const targets = [...header.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(targets).toContain('features');
    expect(targets.length).toBeGreaterThan(2);
    for (const t of targets) expect(ids(page), t).toContain(t);
  });
});
