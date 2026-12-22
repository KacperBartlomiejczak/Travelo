import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : /\.(tsx?|css)$/.test(e.name) && !e.name.endsWith('.test.ts') ? [join(dir, e.name)] : []));

describe('cover photos', () => {
  const text = [...sources(join(root, 'src')), join(root, 'index.html')].map((f) => readFileSync(f, 'utf8')).join('\n');
  const paths = [...new Set(text.match(/\/covers\/[\w.-]+/g) ?? [])];

  it('are used at least by the hero and the closing card', () => expect(paths.length).toBeGreaterThanOrEqual(2));
  it.each(paths)('%s exists in public/', (p) => expect(existsSync(join(root, 'public', p))).toBe(true));
});
