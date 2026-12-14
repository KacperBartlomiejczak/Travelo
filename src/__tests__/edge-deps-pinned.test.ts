import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const functionsDir = join(__dirname, '..', '..', 'supabase', 'functions');
const configs = readdirSync(functionsDir)
  .map((name) => join(functionsDir, name, 'deno.json'))
  .filter((path) => existsSync(path))
  .map((path) => ({
    path,
    imports: (JSON.parse(readFileSync(path, 'utf8')) as { imports?: Record<string, string> })
      .imports ?? {},
  }));

const versionOf = (specifier: string, pkg: string): string | undefined =>
  specifier.match(new RegExp(`^npm:${pkg.replace('/', '\\/')}@([^/]+)`))?.[1];

describe('edge function dependencies', () => {
  it('finds deno.json files', () => {
    expect(configs.length).toBeGreaterThan(0);
  });

  it.each(configs.map((c) => [c.path, c.imports] as const))(
    '%s has no caret or tilde ranges',
    (_path, imports) => {
      for (const specifier of Object.values(imports)) {
        expect(specifier).not.toMatch(/@[\^~]/);
      }
    },
  );

  it.each(['zod', '@supabase/supabase-js'])('%s is the same version everywhere', (pkg) => {
    const versions = new Set(configs.map((c) => versionOf(c.imports[pkg] ?? '', pkg)));
    expect([...versions]).toHaveLength(1);
    expect([...versions][0]).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
