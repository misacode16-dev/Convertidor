import { encode } from 'uqr';

/**
 * Generador de códigos QR.
 *
 * `uqr` solo calcula la matriz de módulos. El dibujo es nuestro y sale siempre
 * de un único SVG: la vista previa, la descarga SVG y el PNG (que es ese mismo
 * SVG dibujado en un canvas) son idénticos.
 */

// --- Contenido por tipo ------------------------------------------------------

export type QrType = 'link' | 'text' | 'wifi' | 'whatsapp' | 'contact' | 'email' | 'phone';

export interface QrFields {
  text?: string;
  url?: string;
  ssid?: string;
  password?: string;
  security?: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
  waPhone?: string;
  waMessage?: string;
  firstName?: string;
  lastName?: string;
  org?: string;
  phone?: string;
  email?: string;
  website?: string;
  mailTo?: string;
  mailSubject?: string;
  mailBody?: string;
  telNumber?: string;
  telMode?: 'tel' | 'sms';
  smsBody?: string;
}

/** WiFi: se escapan los caracteres que el formato usa como separadores. */
function escapeWifi(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

/** vCard: se escapan barra, punto y coma, coma y saltos de línea. */
function escapeVcard(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

const digitsOnly = (value: string): string => value.replace(/\D/g, '');

/** Quita espacios y guiones de un teléfono pero conserva el «+» inicial. */
function cleanPhone(value: string): string {
  const trimmed = value.trim();
  return (trimmed.startsWith('+') ? '+' : '') + digitsOnly(trimmed);
}

/** Si parece un dominio sin esquema (ejemplo.com/ruta) le añade https://. */
export function normaliseUrl(value: string): string {
  const url = value.trim();
  if (!url) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return url; // ya tiene esquema (https:, mailto:, tel:…)
  if (/^[^\s/]+\.[^\s/]{2,}(\/.*)?$/.test(url)) return `https://${url}`;
  return url;
}

/**
 * Convierte los campos del formulario en el texto que se codifica en el QR.
 * Devuelve una cadena vacía mientras falte lo imprescindible, para no pintar
 * un QR que no lleve a ninguna parte.
 */
export function buildPayload(type: QrType, f: QrFields): string {
  switch (type) {
    case 'text':
      return f.text?.trim() ? f.text : '';

    case 'link':
      return normaliseUrl(f.url ?? '');

    case 'wifi': {
      const ssid = f.ssid?.trim() ?? '';
      if (!ssid) return '';
      const security = f.security ?? 'WPA';
      const password = security === 'nopass' ? '' : (f.password ?? '');
      const parts = [`T:${security}`, `S:${escapeWifi(ssid)}`];
      if (password) parts.push(`P:${escapeWifi(password)}`);
      if (f.hidden) parts.push('H:true');
      return `WIFI:${parts.join(';')};;`;
    }

    case 'whatsapp': {
      const phone = digitsOnly(f.waPhone ?? '');
      if (!phone) return '';
      const message = f.waMessage?.trim();
      return `https://wa.me/${phone}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
    }

    case 'contact': {
      const first = f.firstName?.trim() ?? '';
      const last = f.lastName?.trim() ?? '';
      if (!first && !last) return '';
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:${escapeVcard(last)};${escapeVcard(first)};;;`,
        `FN:${escapeVcard([first, last].filter(Boolean).join(' '))}`,
      ];
      if (f.org?.trim()) lines.push(`ORG:${escapeVcard(f.org.trim())}`);
      if (f.phone?.trim()) lines.push(`TEL;TYPE=CELL:${cleanPhone(f.phone)}`);
      if (f.email?.trim()) lines.push(`EMAIL:${f.email.trim()}`);
      if (f.website?.trim()) lines.push(`URL:${normaliseUrl(f.website)}`);
      lines.push('END:VCARD');
      return lines.join('\n');
    }

    case 'email': {
      const to = f.mailTo?.trim() ?? '';
      if (!to) return '';
      const query: string[] = [];
      if (f.mailSubject?.trim()) query.push(`subject=${encodeURIComponent(f.mailSubject.trim())}`);
      if (f.mailBody?.trim()) query.push(`body=${encodeURIComponent(f.mailBody.trim())}`);
      return `mailto:${to}${query.length ? `?${query.join('&')}` : ''}`;
    }

    case 'phone': {
      const number = cleanPhone(f.telNumber ?? '');
      if (!digitsOnly(number)) return '';
      if (f.telMode === 'sms') {
        const body = f.smsBody?.trim();
        return `sms:${number}${body ? `?body=${encodeURIComponent(body)}` : ''}`;
      }
      return `tel:${number}`;
    }
  }
}

// --- Matriz ------------------------------------------------------------------

export type QrEcc = 'L' | 'M' | 'Q' | 'H';

export interface QrMatrix {
  size: number;
  data: boolean[][];
  ecc: QrEcc;
  /** Tipo de cada módulo (datos, sincronización, alineación…). */
  types: number[][];
}

export class QrTooLongError extends Error {}

/**
 * Calcula la matriz. Si el texto no cabe con el nivel de corrección pedido
 * prueba con uno más bajo antes de rendirse (L admite unos 2900 caracteres).
 */
export function buildMatrix(text: string, ecc: QrEcc, minVersion = 1): QrMatrix {
  const order: QrEcc[] = ['H', 'Q', 'M', 'L'];
  for (const level of order.slice(order.indexOf(ecc))) {
    try {
      const result = encode(text, { ecc: level, border: 0, minVersion, boostEcc: false });
      return { size: result.size, data: result.data, ecc: level, types: result.types as unknown as number[][] };
    } catch {
      // No cabe con este nivel: se prueba el siguiente.
    }
  }
  throw new QrTooLongError('El texto es demasiado largo para un código QR.');
}

// --- Dibujo ------------------------------------------------------------------

export type QrStyle = 'square' | 'rounded' | 'dots';

export interface QrRenderOptions {
  /** Color de los módulos. */
  foreground: string;
  /** Color del fondo; se ignora si `transparent`. */
  background: string;
  transparent: boolean;
  style: QrStyle;
  /** Lado en píxeles del SVG/PNG resultante. */
  pixels: number;
  /** Logo central ya reducido (data URL). */
  logo?: string | null;
}

/**
 * Geometría de los estilos redondeados. Importante: los patrones de
 * sincronización y de alineación se dibujan SIEMPRE cuadrados. Con ellos
 * redondos, un lector estricto fallaba en 4 de cada 5 códigos; con ellos
 * cuadrados leyó 5 de 5 en todos los estilos, con y sin logo.
 */
const DOT_RADIUS = 0.46;
const ROUND_GAP = 0.04;
const ROUND_RADIUS = 0.3;

/** Margen blanco obligatorio del estándar, en módulos. */
const QUIET_ZONE = 4;
/** Porcentaje del lado que ocupa el logo. Con nivel H se recupera hasta un 30 % del área. */
const LOGO_RATIO = 0.22;

const HEX = /^#[0-9a-f]{6}$/i;
export const safeColor = (value: string, fallback: string): string => (HEX.test(value) ? value : fallback);

function roundedRect(x: number, y: number, w: number, h: number, r: number): string {
  if (r <= 0) return `M${x} ${y}h${w}v${h}h${-w}z`;
  return (
    `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
    `h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`
  );
}

const round = (n: number): number => Math.round(n * 100) / 100;

/** Mínimo de versión (tamaño) cuando hay logo: con códigos muy pequeños el logo taparía demasiado. */
export const MIN_VERSION_WITH_LOGO = 5;

export function renderSvg(matrix: QrMatrix, options: QrRenderOptions): string {
  const n = matrix.size;
  const total = n + QUIET_ZONE * 2;
  const fg = safeColor(options.foreground, '#000000');
  const bg = safeColor(options.background, '#ffffff');

  // Zona que ocupa el logo, en módulos, para no dibujar nada debajo.
  let logoBox: { x0: number; x1: number; y0: number; y1: number } | null = null;
  if (options.logo) {
    const side = Math.max(3, Math.round(n * LOGO_RATIO));
    const start = (n - side) / 2;
    logoBox = { x0: start - 0.5, x1: start + side + 0.5, y0: start - 0.5, y1: start + side + 0.5 };
  }

  const isFinder = (x: number, y: number): boolean =>
    (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const underLogo = (x: number, y: number): boolean =>
    !!logoBox && x + 0.5 > logoBox.x0 && x + 0.5 < logoBox.x1 && y + 0.5 > logoBox.y0 && y + 0.5 < logoBox.y1;

  const shapes: string[] = [];

  // Módulos de datos.
  if (options.style === 'square') {
    // Se juntan los módulos contiguos de cada fila en un solo rectángulo: el SVG pesa mucho menos.
    for (let y = 0; y < n; y++) {
      let x = 0;
      while (x < n) {
        if (!matrix.data[y][x] || isFinder(x, y) || underLogo(x, y)) {
          x++;
          continue;
        }
        const start = x;
        while (x < n && matrix.data[y][x] && !isFinder(x, y) && !underLogo(x, y)) x++;
        shapes.push(`M${start + QUIET_ZONE} ${y + QUIET_ZONE}h${x - start}v1h${-(x - start)}z`);
      }
    }
  } else {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!matrix.data[y][x] || isFinder(x, y) || underLogo(x, y)) continue;
        const px = x + QUIET_ZONE;
        const py = y + QUIET_ZONE;
        const kind = matrix.types?.[y]?.[x];
        // Sincronización (3) y alineación (4): cuadrados, que es lo que buscan los lectores.
        if (kind === 3 || kind === 4) {
          shapes.push(`M${px} ${py}h1v1h-1z`);
        } else if (options.style === 'dots') {
          const r = DOT_RADIUS;
          shapes.push(
            `M${round(px + 0.5 - r)} ${round(py + 0.5)}a${r} ${r} 0 1 0 ${round(2 * r)} 0a${r} ${r} 0 1 0 ${round(-2 * r)} 0z`,
          );
        } else {
          const gap = ROUND_GAP;
          shapes.push(roundedRect(px + gap, py + gap, 1 - 2 * gap, 1 - 2 * gap, ROUND_RADIUS));
        }
      }
    }
  }

  // Los tres «ojos» se dibujan enteros (anillo + centro) para que sigan siendo
  // inconfundibles aunque los módulos de datos sean redondos.
  const eyeRadius = options.style === 'square' ? 0 : options.style === 'dots' ? 2.4 : 1.8;
  const eyes: string[] = [];
  for (const [ex, ey] of [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ]) {
    const x = ex + QUIET_ZONE;
    const y = ey + QUIET_ZONE;
    eyes.push(roundedRect(x, y, 7, 7, eyeRadius));
    eyes.push(roundedRect(x + 1, y + 1, 5, 5, Math.max(0, eyeRadius - 0.7)));
    eyes.push(roundedRect(x + 2, y + 2, 3, 3, eyeRadius > 0 ? 0.9 : 0));
  }

  const background = options.transparent ? '' : `<rect width="${total}" height="${total}" fill="${bg}"/>`;

  let logo = '';
  if (options.logo && logoBox) {
    const pad = 0.35;
    const x = logoBox.x0 + QUIET_ZONE + 0.5 + pad;
    const y = logoBox.y0 + QUIET_ZONE + 0.5 + pad;
    const w = logoBox.x1 - logoBox.x0 - 1 - pad * 2;
    logo = `<image href="${options.logo}" x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(w)}" preserveAspectRatio="xMidYMid meet"/>`;
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${options.pixels}" height="${options.pixels}" viewBox="0 0 ${total} ${total}" shape-rendering="${options.style === 'square' ? 'crispEdges' : 'geometricPrecision'}">` +
    background +
    `<path fill="${fg}" d="${shapes.join('')}"/>` +
    // El anillo del ojo y el hueco se combinan con la regla par-impar.
    `<path fill="${fg}" fill-rule="evenodd" d="${eyes.join('')}"/>` +
    logo +
    `</svg>`
  );
}

// --- Exportación ---------------------------------------------------------------

/** Dibuja el SVG en un canvas y devuelve un PNG con la transparencia intacta. */
export async function svgToPngBlob(svg: string, pixels: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = pixels;
    canvas.height = pixels;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo crear el PNG.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, pixels, pixels);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo crear el PNG.'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

// --- Contraste ---------------------------------------------------------------

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const v = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export type ContrastProblem = 'low' | 'inverted' | null;

/** Un QR necesita módulos oscuros sobre fondo claro y bastante contraste. */
export function checkContrast(foreground: string, background: string, transparent: boolean): ContrastProblem {
  const fg = luminance(safeColor(foreground, '#000000'));
  // Con fondo transparente no se sabe qué habrá detrás: se compara con blanco.
  const bg = transparent ? 1 : luminance(safeColor(background, '#ffffff'));
  const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
  if (ratio < 3) return 'low';
  if (fg > bg) return 'inverted';
  return null;
}
