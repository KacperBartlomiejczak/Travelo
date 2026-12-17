import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { ImageManipulator } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { UnsupportedTicketFileError } from '@/data/ticket-import';
import { pickTicketFile, pickTicketPhoto } from '@/features/ticket-import/ticket-pick';
import { TICKET_MAX_BYTES, TICKET_MAX_IMAGE_PIXELS } from '@/schemas';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));

const getDoc = jest.mocked(getDocumentAsync);
const launch = jest.mocked(launchImageLibraryAsync);
const base64 = jest.fn();
const remove = jest.fn();
let localSize: number | undefined;
let headerBytes: Uint8Array | null;
const closeHandle = jest.fn();
const fileUris: string[] = [];
const PDF_B64 = btoa('%PDF-1.4 hello');
// A saved JPEG as the manipulator writes it: SOI, APP0, SOF of 2000x1500 (the server reads the frame size).
const JPEG_B64 = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x05, 0xdc, 0x07, 0xd0, 3, 1, 0x22, 0));

beforeEach(() => {
  getDoc.mockReset();
  launch.mockReset();
  base64.mockReset();
  remove.mockReset();
  jest.mocked(ImageManipulator.manipulate).mockReset();
  fileUris.length = 0;
  localSize = undefined;
  headerBytes = null;
  closeHandle.mockReset();
  jest.mocked(File).mockImplementation((uri: unknown) => {
    fileUris.push(String(uri));
    const open = () => {
      if (!headerBytes) throw new Error('unreadable');
      return { readBytes: async () => headerBytes, close: closeHandle };
    };
    return { base64, delete: remove, size: localSize, open } as unknown as File;
  });
});

function mockManipulator(saved: { base64?: string; uri?: string }, side = { width: 4000, height: 3000 }) {
  const saveAsync = jest.fn(async () => ({ uri: 'file:///cache/out.jpg', ...saved }));
  const resize = jest.fn();
  const shrunk = { release: jest.fn(), saveAsync };
  const rendered = { ...side, release: jest.fn(), saveAsync };
  const context = { release: jest.fn(), resize, renderAsync: jest.fn(async () => rendered) };
  const resized = { release: jest.fn(), renderAsync: jest.fn(async () => shrunk) };
  resize.mockReturnValue(resized);
  jest.mocked(ImageManipulator.manipulate).mockReturnValue(context as never);
  return { resize, saveAsync };
}

const picked = (size?: number) => ({ canceled: false as const, assets: [{ uri: 'file:///cache/t.pdf', name: 't.pdf', size, lastModified: 0 }] });

describe('pickTicketFile', () => {
  it('asks for one PDF or image copied to the cache', async () => {
    getDoc.mockResolvedValue({ canceled: true, assets: null });
    await pickTicketFile();
    expect(getDoc).toHaveBeenCalledWith({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true, multiple: false });
  });

  it('gives null when cancelled', async () => {
    getDoc.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickTicketFile()).resolves.toBeNull();
  });

  it('returns the base64 and mime type of a real PDF', async () => {
    getDoc.mockResolvedValue(picked(100));
    base64.mockResolvedValue(PDF_B64);
    await expect(pickTicketFile()).resolves.toEqual({ mimeType: 'application/pdf', dataBase64: PDF_B64 });
  });

  it('throws unsupported_file when the file is not a PDF', async () => {
    getDoc.mockResolvedValue(picked(100));
    base64.mockResolvedValue(btoa('not a pdf at all'));
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'unsupported_file' });
    await expect(pickTicketFile()).rejects.toBeInstanceOf(UnsupportedTicketFileError);
  });

  it('throws file_too_large from the reported size without reading the file', async () => {
    getDoc.mockResolvedValue(picked(TICKET_MAX_BYTES + 1));
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'file_too_large' });
    expect(base64).not.toHaveBeenCalled();
  });

  it('reads a file whose size is not reported', async () => {
    getDoc.mockResolvedValue(picked(undefined));
    base64.mockResolvedValue(PDF_B64);
    await expect(pickTicketFile()).resolves.toEqual({ mimeType: 'application/pdf', dataBase64: PDF_B64 });
  });

  it('throws file_too_large from the local file size when the picker reports none, without reading it', async () => {
    getDoc.mockResolvedValue(picked(undefined));
    localSize = TICKET_MAX_BYTES + 1;
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'file_too_large' });
    expect(base64).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('deletes the cached copy after a successful read', async () => {
    getDoc.mockResolvedValue(picked(100));
    base64.mockResolvedValue(PDF_B64);
    await pickTicketFile();
    expect(fileUris).toContain('file:///cache/t.pdf');
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('deletes the cached copy after a failed sniff', async () => {
    getDoc.mockResolvedValue(picked(100));
    base64.mockResolvedValue(btoa('not a pdf at all'));
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'unsupported_file' });
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('deletes the cached copy when the file is too large', async () => {
    getDoc.mockResolvedValue(picked(TICKET_MAX_BYTES + 1));
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'file_too_large' });
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe('pickTicketFile with an image', () => {
  const image = (name: string, mimeType?: string, size = 100) => ({
    canceled: false as const,
    assets: [{ uri: `file:///cache/${name}`, name, size, mimeType, lastModified: 0 }],
  });

  it.each([
    ['photo.png', 'image/png'],
    ['photo.heic', 'image/heic'],
    ['photo.heif', undefined],
    ['photo.jpg', 'image/jpeg'],
  ])('shrinks %s to a JPEG and sends it as image/jpeg', async (name, mime) => {
    getDoc.mockResolvedValue(image(name, mime));
    const { resize, saveAsync } = mockManipulator({ base64: JPEG_B64 });
    await expect(pickTicketFile()).resolves.toEqual({ mimeType: 'image/jpeg', dataBase64: JPEG_B64 });
    expect(resize).toHaveBeenCalledWith({ width: 2000 });
    expect(saveAsync).toHaveBeenCalledWith(expect.objectContaining({ format: 'jpeg', base64: true }));
    expect(base64).not.toHaveBeenCalled();
  });

  it('deletes the saved copy and the picker cache copy', async () => {
    getDoc.mockResolvedValue(image('photo.png', 'image/png'));
    mockManipulator({ base64: JPEG_B64 });
    await pickTicketFile();
    expect(fileUris).toEqual(['file:///cache/photo.png', 'file:///cache/out.jpg', 'file:///cache/photo.png']);
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('throws file_too_large for an image over the limit without decoding it', async () => {
    getDoc.mockResolvedValue(image('photo.png', 'image/png', TICKET_MAX_BYTES + 1));
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'file_too_large' });
    expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('throws unsupported_file when the image cannot be decoded', async () => {
    getDoc.mockResolvedValue(image('photo.heic', 'image/heic'));
    jest.mocked(ImageManipulator.manipulate).mockReturnValue({ release: jest.fn(), renderAsync: jest.fn().mockRejectedValue(new Error('boom')) } as never);
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'unsupported_file' });
    await expect(pickTicketFile()).rejects.toBeInstanceOf(UnsupportedTicketFileError);
    expect(remove).toHaveBeenCalled();
  });

  it.each([
    ['notes.txt', 'text/plain'],
    ['anim.gif', 'image/gif'],
    ['sheet.xlsx', undefined],
  ])('throws unsupported_file for %s without reading it', async (name, mime) => {
    getDoc.mockResolvedValue(image(name, mime));
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'unsupported_file' });
    expect(base64).not.toHaveBeenCalled();
    expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe('decompression bombs', () => {
  const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
  const ascii = (t: string) => [...t].map((c) => c.charCodeAt(0));
  const png = (w: number, h: number) =>
    new Uint8Array([0x89, ...ascii('PNG'), 0x0d, 0x0a, 0x1a, 0x0a, ...u32(13), ...ascii('IHDR'), ...u32(w), ...u32(h), 8, 6, 0, 0, 0]);
  const jpeg = (w: number, h: number) =>
    new Uint8Array([0xff, 0xd8, 0xff, 0xc0, ...u16(11), 8, ...u16(h), ...u16(w), 3, 1, 0x22, 0]);
  const heic = (w: number, h: number) =>
    new Uint8Array([...u32(24), ...ascii('ftyp'), ...ascii('heic'), ...u32(0), ...ascii('mif1'), ...u32(40), ...ascii('meta'), ...u32(20), ...ascii('ispe'), ...u32(0), ...u32(w), ...u32(h)]);
  const image = (name: string, mimeType: string) => ({
    canceled: false as const,
    assets: [{ uri: `file:///cache/${name}`, name, size: 100, mimeType, lastModified: 0 }],
  });
  const side = Math.ceil(Math.sqrt(TICKET_MAX_IMAGE_PIXELS)) + 1;

  it.each([
    ['photo.png', 'image/png', png(20000, 20000)],
    ['photo.jpg', 'image/jpeg', jpeg(20000, 20000)],
    ['photo.heic', 'image/heic', heic(20000, 20000)],
  ])('throws file_too_large for an over-limit %s before decoding', async (name, mime, bytes) => {
    getDoc.mockResolvedValue(image(name, mime));
    headerBytes = bytes;
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'file_too_large' });
    await expect(pickTicketFile()).rejects.toBeInstanceOf(UnsupportedTicketFileError);
    expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalled();
  });

  it('rejects just over the pixel limit and accepts exactly at it', async () => {
    getDoc.mockResolvedValue(image('photo.png', 'image/png'));
    headerBytes = png(TICKET_MAX_IMAGE_PIXELS + 1, 1);
    await expect(pickTicketFile()).rejects.toMatchObject({ code: 'file_too_large' });
    headerBytes = png(TICKET_MAX_IMAGE_PIXELS, 1);
    mockManipulator({ base64: JPEG_B64 });
    await expect(pickTicketFile()).resolves.toEqual({ mimeType: 'image/jpeg', dataBase64: JPEG_B64 });
  });

  it('resizes an image within the limit as before', async () => {
    getDoc.mockResolvedValue(image('photo.png', 'image/png'));
    headerBytes = png(4000, 3000);
    const { resize } = mockManipulator({ base64: JPEG_B64 });
    await expect(pickTicketFile()).resolves.toEqual({ mimeType: 'image/jpeg', dataBase64: JPEG_B64 });
    expect(resize).toHaveBeenCalledWith({ width: 2000 });
    expect(closeHandle).toHaveBeenCalled();
  });

  it('lets the decoder try when the dimensions cannot be read', async () => {
    getDoc.mockResolvedValue(image('photo.png', 'image/png')); // headerBytes null: open() throws
    const { resize } = mockManipulator({ base64: JPEG_B64 });
    await expect(pickTicketFile()).resolves.toEqual({ mimeType: 'image/jpeg', dataBase64: JPEG_B64 });
    expect(resize).toHaveBeenCalled();
  });

  it('throws file_too_large for a gallery asset over the limit from its width and height, without decoding', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/p.jpeg', width: side, height: side }] } as never);
    await expect(pickTicketPhoto()).rejects.toMatchObject({ code: 'file_too_large' });
    expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('reads the header of a gallery asset that reports 0 x 0', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/p.heic', width: 0, height: 0 }] } as never);
    headerBytes = heic(20000, 20000);
    await expect(pickTicketPhoto()).rejects.toMatchObject({ code: 'file_too_large' });
    expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
  });
});

describe('pickTicketPhoto', () => {
  const asset = { uri: 'file:///data/user/0/app/cache/ImagePicker/p.jpeg', width: 4000, height: 3000 };

  it('opens the gallery for images only', async () => {
    launch.mockResolvedValue({ canceled: true, assets: null });
    await pickTicketPhoto();
    expect(launch).toHaveBeenCalledWith({ mediaTypes: ['images'] });
  });

  it('gives null when cancelled', async () => {
    launch.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickTicketPhoto()).resolves.toBeNull();
  });

  it('shrinks the longer side to 2000 px, saves a JPEG and returns its base64', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [asset] } as never);
    const { resize, saveAsync } = mockManipulator({ base64: JPEG_B64 });
    await expect(pickTicketPhoto()).resolves.toEqual({ mimeType: 'image/jpeg', dataBase64: JPEG_B64 });
    expect(resize).toHaveBeenCalledWith({ width: 2000 });
    expect(saveAsync).toHaveBeenCalledWith(expect.objectContaining({ format: 'jpeg', base64: true }));
  });

  it('saves without resizing when the image is already within 2000 px', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [asset] } as never);
    const { resize, saveAsync } = mockManipulator({ base64: JPEG_B64 }, { width: 1500, height: 1000 });
    await expect(pickTicketPhoto()).resolves.toEqual({ mimeType: 'image/jpeg', dataBase64: JPEG_B64 });
    expect(resize).not.toHaveBeenCalled();
    expect(saveAsync).toHaveBeenCalledTimes(1);
  });

  it('deletes the saved copy and the picker cache copy', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [asset] } as never);
    mockManipulator({ base64: JPEG_B64 });
    await pickTicketPhoto();
    expect(fileUris).toEqual(['file:///cache/out.jpg', asset.uri]);
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('deletes the picker cache copy when rendering throws', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [asset] } as never);
    jest.mocked(ImageManipulator.manipulate).mockReturnValue({ release: jest.fn(), renderAsync: jest.fn().mockRejectedValue(new Error('boom')) } as never);
    await expect(pickTicketPhoto()).rejects.toThrow('boom');
    expect(fileUris).toEqual([asset.uri]);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('deletes the saved copy after a failed sniff', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [asset] } as never);
    mockManipulator({ base64: PDF_B64 });
    await expect(pickTicketPhoto()).rejects.toMatchObject({ code: 'unsupported_file' });
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('throws unsupported_file when the result is not a JPEG', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [asset] } as never);
    mockManipulator({ base64: PDF_B64 });
    await expect(pickTicketPhoto()).rejects.toMatchObject({ code: 'unsupported_file' });
  });
});
