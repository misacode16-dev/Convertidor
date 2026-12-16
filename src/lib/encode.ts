/**
 * Codificación de ImageData al formato de salida. Se ejecuta dentro del Web Worker.
 * Los codificadores WASM se importan bajo demanda: solo viajan por la red
 * cuando el usuario pide ese formato concreto.
 */
import { ERRORS } from './limits';
import { FORMATS, type FormatId } from './formats';

export interface EncodeOptions {
  /** 1-100. Solo tiene efecto en los formatos con pérdida. */
  quality?: number;
  /** Color de relleno al pasar de un formato con transparencia a uno sin ella. */
  background?: string;
  /**
   * Pasa el PNG por oxipng. El PNG no tiene ajuste de calidad, así que es la
   * única forma real de que el compresor reduzca su peso, y lo hace sin pérdida.
   */
  optimise?: boolean;
}

/** ¿Hay algún píxel no opaco? Decide si hace falta aplanar o usar paleta con transparencia. */
export function hasAlphaPixels(image: ImageData): boolean {
  const { data } = image;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 255) return true;
  }
  return false;
}

/**
 * Rellena la transparencia con un color sólido.
 * Sin esto, un PNG transparente convertido a JPG sale con el fondo negro.
 */
function flatten(image: ImageData, background: string): ImageData {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error(ERRORS.encodeFailed);

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, image.width, image.height);

  const source = new OffscreenCanvas(image.width, image.height);
  source.getContext('2d')!.putImageData(image, 0, 0);
  ctx.drawImage(source, 0, 0);

  return ctx.getImageData(0, 0, image.width, image.height);
}

/** JPG, PNG y WebP: el propio navegador los codifica. */
async function encodeNative(image: ImageData, format: FormatId, quality: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(ERRORS.encodeFailed);
  ctx.putImageData(image, 0, 0);

  const info = FORMATS[format];
  const blob = await canvas.convertToBlob(
    info.hasQuality ? { type: info.mime, quality: quality / 100 } : { type: info.mime },
  );

  // Safari devuelve PNG en silencio si no admite el tipo pedido.
  if (blob.type !== info.mime) throw new Error(ERRORS.unsupported);
  return blob;
}

/**
 * PNG: el lienzo genera un PNG correcto pero poco apretado. oxipng lo recomprime
 * sin tocar un solo píxel. Si no consigue mejorarlo, devolvemos el original.
 */
async function encodePng(image: ImageData, optimise: boolean): Promise<Blob> {
  const blob = await encodeNative(image, 'png', 100);
  if (!optimise) return blob;

  try {
    const { default: optimisePng } = await import('@jsquash/oxipng/optimise');
    const buffer = await optimisePng(await blob.arrayBuffer(), { level: 3, optimiseAlpha: true });
    const optimised = new Blob([buffer], { type: FORMATS.png.mime });
    return optimised.size > 0 && optimised.size < blob.size ? optimised : blob;
  } catch {
    return blob;
  }
}

async function encodeAvif(image: ImageData, quality: number): Promise<Blob> {
  const { default: encode } = await import('@jsquash/avif/encode');
  const buffer = await encode(image, { quality, speed: 8 });
  return new Blob([buffer], { type: FORMATS.avif.mime });
}

async function encodeGif(image: ImageData): Promise<Blob> {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');

  const transparent = hasAlphaPixels(image);
  const paletteFormat = transparent ? 'rgba4444' : 'rgb565';

  const palette = quantize(image.data, 256, { format: paletteFormat });
  const indexed = applyPalette(image.data, palette, paletteFormat);

  const gif = GIFEncoder();
  gif.writeFrame(indexed, image.width, image.height, { palette, transparent });
  gif.finish();

  return new Blob([gif.bytes()], { type: FORMATS.gif.mime });
}

async function encodeTiff(image: ImageData): Promise<Blob> {
  const UTIF = await import('utif2');
  const buffer = UTIF.encodeImage(new Uint8Array(image.data.buffer), image.width, image.height);
  return new Blob([buffer], { type: FORMATS.tiff.mime });
}

/**
 * BMP de 24 bits, sin comprimir, filas de abajo arriba y rellenadas a múltiplos
 * de 4 bytes. Es el sabor que abre cualquier programa, incluidos los antiguos.
 */
function encodeBmp(image: ImageData): Blob {
  const { width, height, data } = image;
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelBytes = rowSize * height;
  const fileSize = 54 + pixelBytes;

  const out = new Uint8Array(fileSize);
  const view = new DataView(out.buffer);

  // Cabecera BITMAPFILEHEADER
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);

  // Cabecera BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelBytes, true);
  view.setInt32(38, 2835, true); // 72 ppp
  view.setInt32(42, 2835, true);

  for (let y = 0; y < height; y++) {
    const sourceRow = (height - 1 - y) * width * 4;
    let target = 54 + y * rowSize;
    for (let x = 0; x < width; x++) {
      const i = sourceRow + x * 4;
      out[target++] = data[i + 2]; // B
      out[target++] = data[i + 1]; // G
      out[target++] = data[i];     // R
    }
  }

  return new Blob([out], { type: FORMATS.bmp.mime });
}

/** Codifica una imagen ya descodificada al formato de destino. */
export async function encode(
  image: ImageData,
  format: FormatId,
  { quality = 80, background = '#ffffff', optimise = false }: EncodeOptions = {},
): Promise<Blob> {
  const target = FORMATS[format];
  const source = !target.alpha && hasAlphaPixels(image) ? flatten(image, background) : image;

  switch (format) {
    case 'png':
      return encodePng(source, optimise);
    case 'jpg':
    case 'webp':
      return encodeNative(source, format, quality);
    case 'avif':
      return encodeAvif(source, quality);
    case 'gif':
      return encodeGif(source);
    case 'tiff':
      return encodeTiff(source);
    case 'bmp':
      return encodeBmp(source);
    default:
      throw new Error(ERRORS.unsupported);
  }
}
