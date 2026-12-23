import type { APIRoute } from 'astro';
import { converters } from '../data/converters';
import { FORMATS } from '../lib/formats';
import { MAX_FILES, MAX_FILE_BYTES } from '../lib/limits';
import { SITE_NAME, SITE_DESCRIPTION, absoluteUrl } from '../config/site';

/**
 * Resumen del sitio para modelos de lenguaje (https://llmstxt.org).
 * Se genera con los datos reales para que no se desincronice con las páginas.
 */
export const GET: APIRoute = () => {
  const maxMb = MAX_FILE_BYTES / 1024 / 1024;
  const line = (title: string, path: string, note: string) => `- [${title}](${absoluteUrl(path)}): ${note}`;

  const popular = converters
    .filter((c) => c.priority)
    .map((c) => line(c.h1, `/convertidores/${c.slug}`, c.description));

  const body = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

${SITE_NAME} es un conjunto de herramientas gratuitas para imágenes y vídeo, en español. Todo se procesa en el navegador del usuario (WebAssembly): los archivos no se suben a ningún servidor. No requiere registro ni tiene límite de usos. Hasta ${MAX_FILES} imágenes de ${maxMb} MB por vez. Las herramientas necesitan conexión a internet para cargar.

## Herramientas

${line('Comprimir imágenes', '/convertidores/comprimir-imagenes', 'reduce el peso de JPG, PNG, WebP y AVIF manteniendo la calidad visual.')}
${line('Comprimir vídeo', '/convertidores/comprimir-video', 'reduce el peso de vídeos MP4, MOV, WebM y MKV; la salida es MP4.')}
${line('Generador de códigos QR', '/generador-codigo-qr', 'QR de enlaces, WiFi, WhatsApp, contactos y más; descarga en PNG y SVG.')}
${line('Imagen a texto (OCR)', '/imagen-a-texto', 'extrae el texto de fotos y capturas en español e inglés; descarga en .txt.')}
${line('Todos los convertidores', '/convertidores', `${converters.length} conversiones entre ${Object.values(FORMATS).map((f) => f.label).join(', ')}.`)}

## Convertidores principales

${popular.join('\n')}

## Información legal

${line('Política de privacidad', '/privacidad', 'qué datos se tratan y por qué los archivos nunca salen del dispositivo.')}
${line('Términos de uso', '/terminos', 'condiciones del servicio.')}
${line('Política de cookies', '/cookies', 'cookies y tecnologías similares.')}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
