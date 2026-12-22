/** Registro de formatos: qué sabe hacer el navegador y qué necesita WASM. */

export type FormatId = 'jpg' | 'png' | 'webp' | 'avif' | 'gif' | 'bmp' | 'tiff' | 'svg' | 'ico';

export interface FormatInfo {
  id: FormatId;
  /** Etiqueta corta para la interfaz. */
  label: string;
  /** Nombre completo del formato. */
  name: string;
  /** Extensión del archivo generado. */
  ext: string;
  mime: string;
  /** Extensiones y tipos MIME aceptados en el input de archivos. */
  accept: string;
  /** Admite transparencia. */
  alpha: boolean;
  /** La compresión descarta información. */
  lossy: boolean;
  /** El ajuste de calidad tiene efecto. */
  hasQuality: boolean;
  /** El navegador lo descodifica sin ayuda. */
  nativeDecode: boolean;
  /** El navegador lo codifica sin ayuda. */
  nativeEncode: boolean;
}

export const FORMATS: Record<FormatId, FormatInfo> = {
  jpg: {
    id: 'jpg', label: 'JPG', name: 'JPEG', ext: 'jpg', mime: 'image/jpeg',
    accept: '.jpg,.jpeg,image/jpeg',
    alpha: false, lossy: true, hasQuality: true, nativeDecode: true, nativeEncode: true,
  },
  png: {
    id: 'png', label: 'PNG', name: 'PNG', ext: 'png', mime: 'image/png',
    accept: '.png,image/png',
    alpha: true, lossy: false, hasQuality: false, nativeDecode: true, nativeEncode: true,
  },
  webp: {
    id: 'webp', label: 'WebP', name: 'WebP', ext: 'webp', mime: 'image/webp',
    accept: '.webp,image/webp',
    alpha: true, lossy: true, hasQuality: true, nativeDecode: true, nativeEncode: true,
  },
  avif: {
    id: 'avif', label: 'AVIF', name: 'AVIF', ext: 'avif', mime: 'image/avif',
    accept: '.avif,image/avif',
    alpha: true, lossy: true, hasQuality: true, nativeDecode: true, nativeEncode: false,
  },
  gif: {
    id: 'gif', label: 'GIF', name: 'GIF', ext: 'gif', mime: 'image/gif',
    accept: '.gif,image/gif',
    alpha: true, lossy: true, hasQuality: false, nativeDecode: true, nativeEncode: false,
  },
  bmp: {
    id: 'bmp', label: 'BMP', name: 'BMP', ext: 'bmp', mime: 'image/bmp',
    accept: '.bmp,image/bmp',
    alpha: false, lossy: false, hasQuality: false, nativeDecode: true, nativeEncode: false,
  },
  tiff: {
    id: 'tiff', label: 'TIFF', name: 'TIFF', ext: 'tiff', mime: 'image/tiff',
    accept: '.tif,.tiff,image/tiff',
    alpha: true, lossy: false, hasQuality: false, nativeDecode: false, nativeEncode: false,
  },
  svg: {
    id: 'svg', label: 'SVG', name: 'SVG', ext: 'svg', mime: 'image/svg+xml',
    accept: '.svg,image/svg+xml',
    alpha: true, lossy: false, hasQuality: false, nativeDecode: true, nativeEncode: false,
  },
  ico: {
    id: 'ico', label: 'ICO', name: 'ICO', ext: 'ico', mime: 'image/x-icon',
    accept: '.ico,image/x-icon,image/vnd.microsoft.icon',
    alpha: true, lossy: false, hasQuality: false, nativeDecode: true, nativeEncode: false,
  },
};

/** Formatos de imagen «de píxeles»: los que admiten por defecto las herramientas genéricas. */
export const RASTER_IDS: FormatId[] = ['jpg', 'png', 'webp', 'avif', 'gif', 'bmp', 'tiff'];

export const FORMAT_IDS = Object.keys(FORMATS) as FormatId[];

/** Deduce el formato de un archivo por su extensión, con el MIME como respaldo. */
export function detectFormat(file: { name: string; type: string }): FormatId | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'jpeg' || ext === 'jpe') return 'jpg';
  if (ext === 'tif') return 'tiff';
  if (FORMAT_IDS.includes(ext as FormatId)) return ext as FormatId;

  const byMime = FORMAT_IDS.find((id) => FORMATS[id].mime === file.type);
  return byMime ?? null;
}

/**
 * Deduce el formato por el CONTENIDO del archivo (sus primeros bytes), no por el
 * nombre: así un PNG renombrado a «foto.gif» sigue siendo un PNG. Devuelve null
 * si no coincide con ningún formato de imagen conocido.
 */
export async function sniffFormat(file: Blob): Promise<FormatId | null> {
  const bytes = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'png';
  if (ascii(0, 4) === 'GIF8') return 'gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (ascii(0, 2) === 'BM') return 'bmp';
  if ((ascii(0, 2) === 'II' && bytes[2] === 0x2a && bytes[3] === 0) || (ascii(0, 2) === 'MM' && bytes[2] === 0 && bytes[3] === 0x2a)) return 'tiff';
  if (ascii(4, 8) === 'ftyp' && /^(avif|avis)/.test(ascii(8, 12))) return 'avif';
  if (/<svg[\s>]/i.test(new TextDecoder().decode(bytes))) return 'svg';
  return null;
}

/** Cambia la extensión de un nombre de archivo por la del formato de destino. */
export function renameTo(fileName: string, format: FormatId): string {
  const base = fileName.replace(/\.[^/.]+$/, '') || 'imagen';
  return `${base}.${FORMATS[format].ext}`;
}

/** Cadena para el atributo accept de un input que admite varios formatos. */
export function acceptFor(ids: FormatId[]): string {
  return ids.map((id) => FORMATS[id].accept).join(',');
}
