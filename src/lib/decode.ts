/**
 * Descodificación de imágenes a ImageData. Se ejecuta dentro del Web Worker.
 */
import { ERRORS, MAX_PIXELS } from './limits';
import type { FormatId } from './formats';

/** Pasa un ImageBitmap a ImageData usando un lienzo fuera de pantalla. */
function bitmapToImageData(bitmap: ImageBitmap): ImageData {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error(ERRORS.decodeFailed);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** El navegador se encarga: JPG, PNG, WebP, GIF (primer fotograma), BMP y AVIF moderno. */
async function decodeNative(blob: Blob): Promise<ImageData> {
  const bitmap = await createImageBitmap(blob);
  assertPixelBudget(bitmap.width, bitmap.height);
  return bitmapToImageData(bitmap);
}

/** TIFF: ningún navegador lo descodifica, hace falta utif2. */
async function decodeTiff(buffer: ArrayBuffer): Promise<ImageData> {
  const UTIF = await import('utif2');
  const ifds = UTIF.decode(buffer);
  if (!ifds.length) throw new Error(ERRORS.decodeFailed);

  const page = ifds[0];
  UTIF.decodeImage(buffer, page, ifds);
  assertPixelBudget(page.width, page.height);

  const rgba = UTIF.toRGBA8(page);
  if (!rgba?.length) throw new Error(ERRORS.decodeFailed);

  return new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), page.width, page.height);
}

/** AVIF por WASM, solo si el navegador no sabe hacerlo por su cuenta. */
async function decodeAvifWasm(buffer: ArrayBuffer): Promise<ImageData> {
  const { default: decode } = await import('@jsquash/avif/decode');
  const result = await decode(buffer);
  assertPixelBudget(result.width, result.height);
  return result;
}

function assertPixelBudget(width: number, height: number): void {
  if (!width || !height) throw new Error(ERRORS.decodeFailed);
  if (width * height > MAX_PIXELS) throw new Error(ERRORS.tooManyPixels);
}

/**
 * Descodifica un archivo al formato que el resto del flujo entiende.
 * El formato llega ya detectado desde la interfaz.
 */
export async function decodeToImageData(file: Blob, format: FormatId): Promise<ImageData> {
  if (format === 'tiff') {
    return decodeTiff(await file.arrayBuffer());
  }

  if (format === 'avif') {
    try {
      return await decodeNative(file);
    } catch {
      // Navegadores sin AVIF: tiramos del descodificador WASM.
      return decodeAvifWasm(await file.arrayBuffer());
    }
  }

  try {
    return await decodeNative(file);
  } catch (error) {
    if (error instanceof Error && error.message === ERRORS.tooManyPixels) throw error;
    throw new Error(ERRORS.decodeFailed);
  }
}
