import type { File } from 'expo-file-system';

import { parseImageSize, type ImageSize } from '@/lib/ticket-parse/image-size';

export type { ImageSize };

/** The size is in the first bytes of PNG (IHDR), JPEG (SOF) and HEIC (ispe); a JPEG's EXIF thumbnail can push the SOF further, so read generously but never the whole file. */
const HEADER_BYTES = 256 * 1024;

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
