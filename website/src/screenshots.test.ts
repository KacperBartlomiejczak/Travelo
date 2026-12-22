import { describe, expect, it } from 'vitest';
import { SHOTS } from './screenshots';

// Node's fs without @types/node: only what the test needs
type Fs = { readFileSync(path: URL): Uint8Array };
const nodeFs = 'node:fs';
const readFile = async (url: URL) => ((await import(/* @vite-ignore */ nodeFs)) as Fs).readFileSync(url);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('SHOTS', () => {
  it.each(Object.entries(SHOTS))('%s points to an existing PNG of the declared pixel size', async (_name, shot) => {
    const bytes = await readFile(new URL(`../public${shot.src}`, import.meta.url));
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(Array.from(bytes.slice(0, 8))).toEqual(PNG_SIGNATURE);
    // IHDR: width and height are the first two big-endian uint32 after the 8-byte signature and the chunk header
    expect({ width: view.getUint32(16), height: view.getUint32(20) }).toEqual({ width: shot.width, height: shot.height });
  });
});
