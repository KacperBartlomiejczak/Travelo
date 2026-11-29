import { readdirSync, readFileSync } from 'fs';
import { join, relative, sep } from 'path';

// O3: every src/ file that no longer imports the Sunline or legacy theme must be free of color literals. Coverage
// grows by itself as files migrate; never edit this test. The cleanup step widens it to all of src/.
const src = join(__dirname, '../..');
const themeDir = join(src, 'theme');

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === '__mocks__' ? [] : walk(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [path] : [];
  });

const oldTheme = /@\/theme\/(sunline|legacy)|\/theme\/(sunline|legacy)\b|from ['"]\.{1,2}\/(sunline|legacy)\b/;
const hex = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b/;
const rgb = /\brgba?\s*\(/;

const migrated = walk(src).filter((file) => !file.startsWith(themeDir + sep) && !oldTheme.test(readFileSync(file, 'utf8')));

describe('no color literals outside the theme in migrated files', () => {
  it('finds files to scan', () => {
    expect(migrated.length).toBeGreaterThan(0);
  });

  it.each(migrated.map((file) => [relative(src, file).split(sep).join('/'), file] as const))('%s', (_name, file) => {
    const offending = readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((line, index) => ({ line, number: index + 1 }))
      .filter(({ line }) => hex.test(line) || rgb.test(line))
      .map(({ line, number }) => `${number}: ${line.trim()}`);
    expect(offending).toEqual([]);
  });
});
