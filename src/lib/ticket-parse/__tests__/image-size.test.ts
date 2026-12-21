import { readImageSize } from '@/features/ticket-import/image-size';
import { parseImageSize } from '@/lib/ticket-parse/image-size';

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

const png = (w: number, h: number) =>
  new Uint8Array([0x89, ...ascii('PNG'), 0x0d, 0x0a, 0x1a, 0x0a, ...u32(13), ...ascii('IHDR'), ...u32(w), ...u32(h), 8, 6, 0, 0, 0]);

// SOI, an APP0 segment, then a SOF marker: length, precision, height, width.
const jpeg = (w: number, h: number, sof = 0xc0) =>
  new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...u16(4), 0, 0, 0xff, sof, ...u16(11), 8, ...u16(h), ...u16(w), 3, 1, 0x22, 0]);

const ispeBox = (w: number, h: number) => [...u32(20), ...ascii('ispe'), ...u32(0), ...u32(w), ...u32(h)];
const heic = (...sizes: [number, number][]) =>
  new Uint8Array([...u32(24), ...ascii('ftyp'), ...ascii('heic'), ...u32(0), ...ascii('mif1'), ...u32(64), ...ascii('meta'), ...sizes.flatMap(([w, h]) => ispeBox(w, h))]);

describe('parseImageSize', () => {
  it('reads a PNG IHDR', () => expect(parseImageSize(png(20000, 15000))).toEqual({ width: 20000, height: 15000 }));

  it.each([0xc0, 0xc2])('reads a JPEG SOF marker 0x%s', (sof) => expect(parseImageSize(jpeg(4032, 3024, sof))).toEqual({ width: 4032, height: 3024 }));

  it('skips a JPEG DHT marker (0xC4), which is not a frame header', () => {
    const dht = [0xff, 0xc4, ...u16(4), 0, 0];
    const base = jpeg(640, 480);
    const bytes = new Uint8Array([...base.slice(0, 8), ...dht, ...base.slice(8)]);
    expect(parseImageSize(bytes)).toEqual({ width: 640, height: 480 });
  });

  it('reads a HEIC ispe box', () => expect(parseImageSize(heic([30000, 20000]))).toEqual({ width: 30000, height: 20000 }));

  it('takes the largest ispe, so a small thumbnail cannot hide the real image', () =>
    expect(parseImageSize(heic([320, 240], [30000, 20000]))).toEqual({ width: 30000, height: 20000 }));

  it('gives null for truncated PNG, JPEG and HEIC', () => {
    expect(parseImageSize(png(10, 10).slice(0, 20))).toBeNull();
    expect(parseImageSize(jpeg(10, 10).slice(0, 14))).toBeNull();
    expect(parseImageSize(heic([10, 10]).slice(0, 46))).toBeNull();
  });

  it('gives null for unknown or empty bytes', () => {
    expect(parseImageSize(new Uint8Array())).toBeNull();
    expect(parseImageSize(new Uint8Array(ascii('%PDF-1.4 hello world, not an image')))).toBeNull();
  });
});

describe('readImageSize', () => {
  const fileWith = (bytes: Uint8Array) => {
    const close = jest.fn();
    const readBytes = jest.fn(async (_length: number) => bytes);
    return { file: { open: () => ({ readBytes, close }) } as never, close, readBytes };
  };

  it('reads only the header and closes the handle', async () => {
    const { file, close, readBytes } = fileWith(png(100, 50));
    await expect(readImageSize(file)).resolves.toEqual({ width: 100, height: 50 });
    expect(readBytes).toHaveBeenCalledWith(expect.any(Number));
    expect(readBytes.mock.calls[0][0]).toBeLessThanOrEqual(1024 * 1024);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('gives null when the file cannot be opened or read', async () => {
    await expect(readImageSize({ open: () => { throw new Error('nope'); } } as never)).resolves.toBeNull();
    await expect(readImageSize({} as never)).resolves.toBeNull();
  });
});
