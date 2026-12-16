import type { File } from 'expo-file-system';

export type ImageSize = { width: number; height: number };

/** The size is in the first bytes of PNG (IHDR), JPEG (SOF) and HEIC (ispe); a JPEG's EXIF thumbnail can push the SOF further, so read generously but never the whole file. */
const HEADER_BYTES = 256 * 1024;

const ascii = (bytes: Uint8Array, at: number, text: string) => [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));
const u32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const u16 = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];

function pngSize(b: Uint8Array): ImageSize | null {
  // Signature (8) + length (4) + "IHDR" (4) + width (4) + height (4).
  if (b.length < 24 || !ascii(b, 12, 'IHDR')) return null;
  return { width: u32(b, 16), height: u32(b, 20) };
}

function jpegSize(b: Uint8Array): ImageSize | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) i += 1; // Fill byte.
    else if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) i += 2; // Markers without a length.
    else {
      const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isFrame) return { width: u16(b, i + 7), height: u16(b, i + 5) };
      i += 2 + u16(b, i + 2);
    }
  }
  return null;
}

/** Largest `ispe` (image spatial extents) box: a HEIC also holds thumbnails and tiles, none of which may hide the real size. */
function heicSize(b: Uint8Array): ImageSize | null {
  let best: ImageSize | null = null;
  for (let i = 4; i + 16 <= b.length; i++) {
    if (!ascii(b, i, 'ispe')) continue;
    const width = u32(b, i + 8);
    const height = u32(b, i + 12);
    if (!best || width * height > best.width * best.height) best = { width, height };
  }
  return best;
}

/** Pixel size read from the header bytes alone, never decoding; `null` when the format is unknown or the bytes are truncated. */
export function parseImageSize(bytes: Uint8Array): ImageSize | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(bytes, 1, 'PNG')) return pngSize(bytes);
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return jpegSize(bytes);
  if (bytes.length >= 12 && ascii(bytes, 4, 'ftyp')) return heicSize(bytes);
  return null;
}

/** Pixel size of a local image from its first KBs; `null` when it cannot be read (the decoder then decides). */
export async function readImageSize(file: File): Promise<ImageSize | null> {
  try {
    const handle = file.open();
    try {
      return parseImageSize(await handle.readBytes(HEADER_BYTES));
    } finally {
      handle.close();
    }
  } catch {
    return null;
  }
}
