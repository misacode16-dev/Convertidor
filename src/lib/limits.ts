/** Límites del producto. Un único sitio donde cambiarlos. */

/** Máximo de imágenes aceptadas en una tanda. */
export const MAX_FILES = 10;

/** Peso máximo por archivo: 50 MB. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/**
 * Máximo de píxeles por imagen. Los navegadores limitan el área de canvas
 * (Chrome corta sobre los 268 MP, Safari bastante antes), así que rechazamos
 * antes de intentarlo para no colgar la pestaña.
 */
export const MAX_PIXELS = 100_000_000;

/** A partir de cuántos resultados ofrecemos la descarga en .zip. */
export const ZIP_THRESHOLD = 2;

export const ERRORS = {
  tooManyFiles: `Solo se pueden procesar ${MAX_FILES} imágenes a la vez. Se han añadido las ${MAX_FILES} primeras.`,
  tooLarge: `El archivo supera los ${MAX_FILE_BYTES / 1024 / 1024} MB permitidos.`,
  tooManyPixels: 'La imagen tiene demasiados píxeles para procesarla en el navegador.',
  notAnImage: 'El archivo no es una imagen válida o está dañado.',
  decodeFailed: 'No se ha podido leer la imagen. Puede estar dañada o usar un formato poco común.',
  encodeFailed: 'No se ha podido generar el archivo de salida.',
  unsupported: 'Tu navegador no admite este formato.',
  svgInvalid: 'El archivo SVG no es válido o está dañado.',
  svgRender: 'No se ha podido dibujar el SVG. Puede usar elementos que el navegador no admite.',
  traceFailed: 'No se ha podido vectorizar la imagen.',
} as const;

/** Formatea bytes en una cadena legible en español. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** i;
  const decimals = i === 0 ? 0 : value >= 100 ? 0 : 1;
  return `${value.toFixed(decimals).replace('.', ',')} ${units[i]}`;
}

/** Vídeo: un archivo cada vez y hasta 200 MB. */
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
