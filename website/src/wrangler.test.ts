import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const text = readFileSync(join(__dirname, '../wrangler.jsonc'), 'utf8');
const config = JSON.parse(text.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')) as Record<string, unknown>;

describe('wrangler.jsonc', () => {
  it('serves dist as static assets with the 404 page', () => {
    expect(config).toMatchObject({
      name: 'travelo',
      compatibility_date: '2026-12-17',
      workers_dev: false,
      assets: { directory: './dist', not_found_handling: '404-page' },
    });
  });
  it('has no route, so the custom domain stays managed in the dashboard', () => {
    expect(config).not.toHaveProperty('route');
    expect(config).not.toHaveProperty('routes');
  });
});
