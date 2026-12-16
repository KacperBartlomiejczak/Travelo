import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { UnsupportedTicketFileError } from '@/data/ticket-import';
import { readImageSize, type ImageSize } from '@/features/ticket-import/image-size';
import { sniffTicketFile } from '@/lib/ticket-parse/sniff';
import { fitWithin } from '@/lib/trip-photos';
import { TICKET_MAX_BYTES, TICKET_MAX_IMAGE_PIXELS, type ExtractTicketRequest } from '@/schemas';

/** Longer side of a ticket photo sent to the server (ticket-import D8). */
const TICKET_PHOTO_MAX_SIDE = 2000;
const JPEG_QUALITY = 0.8;

/** Throws the typed error when the file fails the same checks the server runs; the file contents are never logged. */
function checked(request: ExtractTicketRequest): ExtractTicketRequest {
  const sniffed = sniffTicketFile(request);
  if (!sniffed.ok) throw new UnsupportedTicketFileError(sniffed.error, sniffed.error);
  return request;
}

/** Deletes a copy the app created (picker cache, saved JPEG); D5: the ticket file is never kept. A failed delete is ignored, the OS clears the cache. */
function discard(uri: string) {
  try {
    new File(uri).delete();
  } catch {
    // Nothing to recover: the file is only a cache copy.
  }
}

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'heic', 'heif'];
const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/heif'];

type PickedKind = 'pdf' | 'image' | null;

/** What the picked file is, by its mime type or else its extension; `null` for anything else. */
function kindOf({ mimeType, name }: { mimeType?: string; name?: string }): PickedKind {
  const mime = mimeType?.toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime && IMAGE_MIME_TYPES.includes(mime)) return 'image';
  if (mime && mime !== 'application/octet-stream') return null;
  const extension = name?.split('.').pop()?.toLowerCase();
  if (extension === 'pdf') return 'pdf';
  return extension && IMAGE_EXTENSIONS.includes(extension) ? 'image' : null;
}

/** Shrinks the image at `pickedUri` to a JPEG (longer side 2000 px) and returns its base64; a file that cannot be decoded is an unsupported file. `size` is the pixel size read without decoding (`null` when unknown): above the pixel cap nothing is decoded. The caller deletes `pickedUri`. */
async function shrinkToJpeg(pickedUri: string, size: ImageSize | null): Promise<ExtractTicketRequest> {
  if (size && size.width * size.height > TICKET_MAX_IMAGE_PIXELS) throw new UnsupportedTicketFileError('file_too_large', 'file_too_large');
  const context = ImageManipulator.manipulate(pickedUri);
  try {
    // The picker's width and height can be 0, so the real size comes from rendering once.
    const rendered = await context.renderAsync();
    try {
      const size = fitWithin(rendered.width, rendered.height, TICKET_PHOTO_MAX_SIDE);
      const options = { format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true };
      let saved;
      if (!size) saved = await rendered.saveAsync(options);
      else {
        const resizer = ImageManipulator.manipulate(rendered);
        try {
          const shrunk = await resizer.resize(size).renderAsync();
          try {
            saved = await shrunk.saveAsync(options);
          } finally {
            shrunk.release();
          }
        } finally {
          resizer.release();
        }
      }
      try {
        return checked({ mimeType: 'image/jpeg', dataBase64: saved.base64 ?? '' });
      } finally {
        discard(saved.uri);
      }
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
  }
}

/** Opens the system file picker for one PDF or image; `null` when closed without a choice. Rejects with `UnsupportedTicketFileError` for a wrong, undecodable or too large file. Images are sent as JPEG. */
export async function pickTicketFile(): Promise<ExtractTicketRequest | null> {
  const result = await getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const { uri, size, mimeType, name } = result.assets[0];
  try {
    const kind = kindOf({ mimeType, name });
    if (!kind) throw new UnsupportedTicketFileError('unsupported_file', 'unsupported_file');
    // The reported size goes first, so a huge file is never read.
    if (size !== undefined && size > TICKET_MAX_BYTES) throw new UnsupportedTicketFileError('file_too_large', 'file_too_large');
    const file = new File(uri);
    // The picker may omit the size, so the cached file's own size is checked before it is read.
    if (file.size > TICKET_MAX_BYTES) throw new UnsupportedTicketFileError('file_too_large', 'file_too_large');
    if (kind === 'image') {
      try {
        return await shrinkToJpeg(uri, await readImageSize(file));
      } catch (error) {
        if (error instanceof UnsupportedTicketFileError) throw error;
        throw new UnsupportedTicketFileError('unsupported_file', 'unsupported_file'); // Decoder failure: never a crash.
      }
    }
    return checked({ mimeType: 'application/pdf', dataBase64: await file.base64() });
  } finally {
    discard(uri);
  }
}

/** Opens the gallery (no camera, Z1) for one photo, shrinks it to a JPEG and returns its base64; `null` when closed without a choice. */
export async function pickTicketPhoto(): Promise<ExtractTicketRequest | null> {
  const result = await launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (result.canceled) return null;
  const { uri: pickedUri, width, height } = result.assets[0];
  try {
    // The asset's own size is free; it can be 0, then the file header tells.
    const size = width > 0 && height > 0 ? { width, height } : await readImageSize(new File(pickedUri));
    return await shrinkToJpeg(pickedUri, size);
  } finally {
    discard(pickedUri); // D5: the picker's app-cache copy is never kept.
  }
}
