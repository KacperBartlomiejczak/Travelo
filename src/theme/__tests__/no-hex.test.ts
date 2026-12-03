import { readdirSync, readFileSync } from 'fs';
import { join, relative, sep } from 'path';

// O3: every src/ file outside src/theme/tokens.ts must be free of color literals and legacy theme imports.
const src = join(__dirname, '../..');
const tokensFile = join(src, 'theme', 'tokens.ts');

const walk = (dir: string, includeTests = false): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!includeTests && (entry.name === '__tests__' || entry.name === '__mocks__')) return [];
      return walk(path, includeTests);
    }
    if (!/\.tsx?$/.test(entry.name) || entry.name.endsWith('.d.ts')) return [];
    if (!includeTests && /\.(test|spec)\.tsx?$/.test(entry.name)) return [];
    return [path];
  });

const legacyThemeImport = /(?:from|require\()\s*['"](?:@\/theme\/|\.{1,2}\/)(?:sunline|legacy)(?:\/|['"])/;
const hex = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b/;
const rgb = /\brgba?\s*\(/;

const scanned = walk(src).filter((file) => file !== tokensFile);

describe('no color literals outside src/theme/tokens.ts', () => {
  it('finds files to scan', () => {
    expect(scanned.length).toBeGreaterThan(0);
  });

  it('has zero files in src/ importing removed sunline or legacy themes', () => {
    const offending = walk(src, true)
      .filter((file) => file !== __filename)
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split(/\r?\n/)
          .map((line, index) => ({ line, number: index + 1 }))
          .filter(({ line }) => legacyThemeImport.test(line))
          .map(({ line, number }) => `${relative(src, file).split(sep).join('/')}:${number}: ${line.trim()}`),
      );
    expect(offending).toEqual([]);
  });

  it.each(scanned.map((file) => [relative(src, file).split(sep).join('/'), file] as const))('%s', (_name, file) => {
    const offending = readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((line, index) => ({ line, number: index + 1 }))
      .filter(({ line }) => hex.test(line) || rgb.test(line))
      .map(({ line, number }) => `${number}: ${line.trim()}`);
    expect(offending).toEqual([]);
  });
});
