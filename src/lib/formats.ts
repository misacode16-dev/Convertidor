/** Registro de formatos: qué sabe hacer el navegador y qué necesita WASM. */

export type FormatId = 'jpg' | 'png' | 'webp' | 'avif' | 'gif' | 'bmp' | 'tiff';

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
};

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

/** Cambia la extensión de un nombre de archivo por la del formato de destino. */
export function renameTo(fileName: string, format: FormatId): string {
  const base = fileName.replace(/\.[^/.]+$/, '') || 'imagen';
  return `${base}.${FORMATS[format].ext}`;
}

/** Cadena para el atributo accept de un input que admite varios formatos. */
export function acceptFor(ids: FormatId[]): string {
  return ids.map((id) => FORMATS[id].accept).join(',');
}
