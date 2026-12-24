import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { notFoundPage } from './notFound';
import { legalPages } from './pages';

export const LEGAL_CSS = 'src/legal/legal.css';

// Emits docs/legal/*.md as static pages, plus 404.html (it needs the same hashed stylesheet). A missing folder or zero pages fails the build:
// a silent miss would make the live legal links show the home page.
export function legalPlugin(dir: string): Plugin {
  return {
    name: 'travelo-legal-pages',
    generateBundle(_, bundle) {
      let names: string[];
      try {
        names = readdirSync(dir).filter((n) => n.endsWith('.md'));
      } catch {
        this.error(`Legal documents folder not found: ${dir}`);
      }
      const css = Object.values(bundle).find((f) => f.type === 'asset' && f.names.some((n) => n === 'legal.css'));
      if (!css) this.error('legal.css was not built');
      const pages = legalPages(names.map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') })), `/${css.fileName}`);
      if (pages.length === 0) this.error(`No legal pages found in ${dir}`);
      for (const p of pages) this.emitFile({ type: 'asset', fileName: p.fileName, source: p.html });
      this.emitFile({ type: 'asset', fileName: '404.html', source: notFoundPage(`/${css.fileName}`) });
    },
  };
}
