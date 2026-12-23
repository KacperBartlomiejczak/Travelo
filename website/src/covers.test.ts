import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';

// Typed by vite/client, so no Node types are needed. Test files are left out: they may name covers on purpose.
const sources = import.meta.glob(['/src/**/*.{ts,tsx,css}', '!/src/**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
// Only the keys are used: the files themselves are never loaded
const covers = Object.keys(import.meta.glob('/public/covers/*'));

describe('cover photos', () => {
  const text = [...Object.values(sources), indexHtml].join('\n');
  const paths = [...new Set(text.match(/\/covers\/[\w.-]+/g) ?? [])];

  it('are used at least by the hero and the closing card', () => expect(paths.length).toBeGreaterThanOrEqual(2));
  it.each(paths)('%s exists in public/', (p) => expect(covers).toContain(`/public${p}`));
});
