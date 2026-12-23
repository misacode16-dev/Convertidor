/**
 * Constantes de marca y despliegue.
 * Cambiar de nombre o de dominio es tocar únicamente este archivo.
 */

export const SITE_NAME = 'PixelCraft';
export const SITE_URL = 'https://pixelcraft27.com';
export const SITE_LOCALE = 'es';

export const SITE_TAGLINE = 'Convierte y comprime tus imágenes al instante';
export const SITE_DESCRIPTION =
  'Convierte y comprime imágenes entre PNG, JPG, WebP, AVIF, GIF, BMP y TIFF sin subir nada a ningún servidor. Gratis, sin registro y sin límite de usos.';

/** Contacto mostrado en las páginas legales. */
export const SITE_EMAIL = 'hola@pixelcraft27.com';

/** Año de inicio, usado en el aviso de copyright del footer. */
export const SITE_YEAR = 2025;

/** Ruta absoluta de la imagen para compartir en redes (1200x630). */
export const OG_IMAGE = '/og-image.png';

/** Construye una URL absoluta a partir de una ruta del sitio. */
export function absoluteUrl(path = '/'): string {
  return new URL(path, SITE_URL).href;
}
