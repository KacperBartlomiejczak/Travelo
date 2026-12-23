import { describe, expect, it } from 'vitest';
import { SHOTS } from './screenshots';

// Node's fs without @types/node: only what the test needs
type Fs = { readFileSync(path: URL): Uint8Array };
const nodeFs = 'node:fs';
const readFile = async (url: URL) => ((await import(/* @vite-ignore */ nodeFs)) as Fs).readFileSync(url);

// JPEG: walk the marker segments to the first start-of-frame (SOF0..SOF15 except DHT, JPG, DAC); it holds height then width
function jpegSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) throw new Error('not a JPEG marker');
    const marker = bytes[at + 1] ?? 0;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
    at += 2 + view.getUint16(at + 2);
  }
  throw new Error('no SOF marker');
}

describe.each(['pl', 'en'] as const)('SHOTS (%s)', (lang) => {
  it.each(Object.entries(SHOTS[lang]))('%s points to an existing file of the declared pixel size', async (_name, shot) => {
    expect(shot.src.startsWith(`/screenshots/${lang}/`)).toBe(true);
    const bytes = await readFile(new URL(`../public${shot.src}`, import.meta.url));
    expect(Array.from(bytes.slice(0, 2))).toEqual([0xff, 0xd8]);
    expect({ width: shot.width, height: shot.height }).toEqual(jpegSize(bytes));
  });
});

describe('SHOTS', () => {
  it('has the same screens in both languages', () => {
    expect(Object.keys(SHOTS.pl).sort()).toEqual(Object.keys(SHOTS.en).sort());
    expect(Object.keys(SHOTS.en)).toEqual(['home', 'sidePanel', 'flights', 'import', 'expenses', 'discover', 'plan']);
  });
  it.each(['pl', 'en'] as const)('points every key to its own file (%s)', (lang) => {
    const files = { home: 'home', sidePanel: 'side-panel', flights: 'flights', import: 'import', expenses: 'expenses', discover: 'discover', plan: 'plan' };
    expect(Object.fromEntries(Object.entries(SHOTS[lang]).map(([k, v]) => [k, v.src]))).toEqual(
      Object.fromEntries(Object.entries(files).map(([k, f]) => [k, `/screenshots/${lang}/${f}.jpg`])),
    );
  });
});
