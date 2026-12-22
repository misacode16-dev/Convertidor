/**
 * Codificación de ImageData al formato de salida. Se ejecuta dentro del Web Worker.
 * Los codificadores WASM se importan bajo demanda: solo viajan por la red
 * cuando el usuario pide ese formato concreto.
 */
import { ERRORS } from './limits';
import { FORMATS, type FormatId } from './formats';

export type VectorMode = 'logo' | 'detail' | 'bw';

/**
 * Ajustes del trazado por tipo de imagen. `pathomit` descarta los trazados
 * diminutos que genera el suavizado de los bordes: pasar de 8 a 50 convierte
 * un logo de 3 colores de 117 trazados (17 KB) en 4 (2 KB) con el mismo aspecto.
 */
const TRACE_PRESETS: Record<VectorMode, Record<string, unknown>> = {
  logo: { numberofcolors: 24, pathomit: 50, colorsampling: 2, colorquantcycles: 3 },
  detail: { numberofcolors: 32, pathomit: 12, colorsampling: 2, colorquantcycles: 3 },
  bw: { numberofcolors: 2, pathomit: 20, colorsampling: 0, colorquantcycles: 1 },
};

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
  /** Tipo de imagen al vectorizar (PNG/JPG → SVG). */
  vectorMode?: VectorMode;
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

/** Ajustes fijos del compresor (no hay controles: se eligen aquí, una sola vez). */
const COMPRESS = { jpg: 75, webp: 75, avif: 50, pngPalettes: [256, 128, 96, 64, 48, 32], pngMinPsnr: 36, pngMaxPixels: 30_000_000 };

/**
 * PNG con pérdida (como TinyPNG): reduce a una paleta de 256 colores. En logos,
 * capturas e ilustraciones baja un 60-80 % sin diferencia visible. Después pasa
 * oxipng. Imágenes enormes (>30 MP) van solo sin pérdida: la paleta tardaría mucho.
 */
async function encodePngLossy(image: ImageData): Promise<Blob | null> {
  if (image.width * image.height > COMPRESS.pngMaxPixels) return null;
  try {
    const mod = (await import('upng-js')) as any;
    const UPNG = mod.default ?? mod;
    const rgba = image.data.buffer.slice(image.data.byteOffset, image.data.byteOffset + image.data.byteLength);

    // Se prueban paletas cada vez más pequeñas y se elige la más pequeña cuya
    // diferencia con el original sigue siendo imperceptible (PSNR alto).
    let best: ArrayBuffer | null = null;
    for (const colors of COMPRESS.pngPalettes) {
      const candidate: ArrayBuffer = UPNG.encode([rgba], image.width, image.height, colors);
      if (best && candidate.byteLength >= best.byteLength) continue;
      if (best && psnr(image.data, UPNG.toRGBA8(UPNG.decode(candidate))[0]) < COMPRESS.pngMinPsnr) break;
      best = candidate;
    }
    if (!best) return null;

    const { default: optimisePng } = await import('@jsquash/oxipng/optimise');
    const buffer = await optimisePng(best, { level: 3, optimiseAlpha: true });
    return new Blob([buffer], { type: FORMATS.png.mime });
  } catch {
    return null;
  }
}

/** Relación señal/ruido (dB) entre dos imágenes RGBA. Por encima de ~36 dB no se distingue a simple vista. */
function psnr(original: Uint8ClampedArray, other: ArrayBuffer): number {
  const b = new Uint8Array(other);
  let sum = 0;
  for (let i = 0; i < original.length; i++) {
    const d = original[i] - b[i];
    sum += d * d;
  }
  return sum === 0 ? 99 : 10 * Math.log10((255 * 255) / (sum / original.length));
}

/** JPG con mozjpeg: a igual calidad visual pesa bastante menos que el del navegador. */
async function encodeJpgCompressed(image: ImageData): Promise<Blob> {
  const { default: encode } = await import('@jsquash/jpeg/encode');
  const buffer = await encode(image, { quality: COMPRESS.jpg, progressive: true });
  return new Blob([buffer], { type: FORMATS.jpg.mime });
}

async function encodeWebpCompressed(image: ImageData): Promise<Blob> {
  const { default: encode } = await import('@jsquash/webp/encode');
  const buffer = await encode(image, { quality: COMPRESS.webp });
  return new Blob([buffer], { type: FORMATS.webp.mime });
}

/**
 * PNG: el lienzo genera un PNG correcto pero poco apretado. oxipng lo recomprime
 * sin tocar un solo píxel. Si no consigue mejorarlo, devolvemos el original.
 */
async function encodePng(image: ImageData, optimise: boolean): Promise<Blob> {
  const blob = await encodeNative(image, 'png', 100);
  if (!optimise) return blob;

  const lossy = await encodePngLossy(image);
  if (lossy && lossy.size < blob.size) return lossy;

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

interface PaletteColor { r: number; g: number; b: number; a: number }

/**
 * Paleta de los colores dominantes de la imagen. El muestreo automático de
 * imagetracerjs se confunde con el ruido de un JPG (un logo azul y blanco
 * acababa con 9 azules casi iguales y 145 trazados). Aquí agrupamos los colores
 * parecidos y le pasamos la paleta ya hecha: el mismo logo queda en 2 formas.
 */
function dominantPalette(image: ImageData, maxColors = 12): PaletteColor[] {
  const { data } = image;
  const total = data.length / 4;
  const MIN_RATIO = 0.003; // un color pequeño pero real (un punto rojo) se conserva
  const MERGE_DISTANCE = 56;

  // Histograma en cubos de 4 bits por canal, guardando la media real de cada cubo.
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  let transparent = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) {
      transparent++;
      continue;
    }
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const b = buckets.get(key);
    if (b) {
      b.n++;
      b.r += data[i];
      b.g += data[i + 1];
      b.b += data[i + 2];
    } else {
      buckets.set(key, { n: 1, r: data[i], g: data[i + 1], b: data[i + 2] });
    }
  }

  const sorted = [...buckets.values()].sort((x, y) => y.n - x.n);
  const clusters: { n: number; r: number; g: number; b: number }[] = [];
  for (const bucket of sorted) {
    const r = bucket.r / bucket.n;
    const g = bucket.g / bucket.n;
    const b = bucket.b / bucket.n;

    let best = -1;
    let bestDist = Infinity;
    clusters.forEach((c, index) => {
      const d = Math.hypot(r - c.r / c.n, g - c.g / c.n, b - c.b / c.n);
      if (d < bestDist) {
        bestDist = d;
        best = index;
      }
    });

    const canStartNew = bucket.n / total >= MIN_RATIO && clusters.length < maxColors;
    if (best >= 0 && (bestDist <= MERGE_DISTANCE || !canStartNew)) {
      const c = clusters[best];
      c.n += bucket.n;
      c.r += bucket.r;
      c.g += bucket.g;
      c.b += bucket.b;
    } else {
      clusters.push({ ...bucket });
    }
  }

  const palette: PaletteColor[] = clusters.map((c) => ({
    r: Math.round(c.r / c.n),
    g: Math.round(c.g / c.n),
    b: Math.round(c.b / c.n),
    a: 255,
  }));
  if (transparent / total >= 0.01) palette.push({ r: 0, g: 0, b: 0, a: 0 });
  return palette;
}

/**
 * Prepara una imagen para el modo «blanco y negro»: devuelve solo la tinta
 * (negro opaco) sobre fondo transparente.
 *
 * Una firma escaneada o fotografiada tiene papel gris y trazos que en algunas
 * zonas son más claros que en otras; un umbral fijo parte la línea. Por eso:
 * 1) se divide cada píxel entre el brillo local del papel (se ignora la
 * iluminación desigual) y 2) el umbral lo calcula Otsu en vez de ser 50 %.
 */
function toInk(image: ImageData): ImageData {
  const { width: w, height: h, data } = image;
  const n = w * h;
  const gray = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    // Lo transparente cuenta como papel (blanco).
    gray[i] = data[p + 3] < 128 ? 255 : 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  // Si ya hay contraste fuerte (negro sobre blanco) no hace falta normalizar.
  const sortedSample = Float32Array.from({ length: Math.min(n, 4096) }, (_, k) => gray[Math.floor((k * n) / Math.min(n, 4096))]).sort();
  const p5 = sortedSample[Math.floor(sortedSample.length * 0.05)];
  const p95 = sortedSample[Math.floor(sortedSample.length * 0.95)];
  const normalise = p95 - p5 < 140;

  let values = gray;
  if (normalise) {
    // Fondo estimado: desenfoque de caja grande con imagen integral.
    const radius = Math.max(6, Math.round(Math.min(w, h) / 6));
    const integral = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        row += gray[y * w + x];
        integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
      }
    }
    values = new Float32Array(n);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(h, y + radius + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(w, x + radius + 1);
        const sum =
          integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1] - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
        const mean = sum / ((x1 - x0) * (y1 - y0));
        values[y * w + x] = Math.min(255, (gray[y * w + x] / Math.max(mean, 1)) * 255);
      }
    }
  }

  // Umbral de Otsu.
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[Math.max(0, Math.min(255, Math.round(values[i])))]++;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];
  let wB = 0;
  let sumB = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = n - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }

  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    if (values[i] <= threshold) out[p + 3] = 255; // tinta: negro opaco
    else {
      out[p] = out[p + 1] = out[p + 2] = 255; // papel: blanco transparente
    }
  }
  return new ImageData(out, w, h);
}

/** Lado máximo que se traza: más píxeles solo añaden tiempo, el SVG escala igual. */
const TRACE_MAX_SIDE = 1600;

/**
 * Vectoriza con imagetracerjs (dominio público). Funciona bien con logotipos,
 * iconos e ilustraciones de pocos colores; con fotografías sale una versión
 * posterizada. Las medidas originales se conservan con width/height + viewBox.
 */
async function encodeSvg(image: ImageData, mode: VectorMode): Promise<Blob> {
  const { default: ImageTracer } = (await import('imagetracerjs')) as unknown as {
    default: { imagedataToSVG: (data: ImageData, options: Record<string, unknown>) => string };
  };

  let work = image;
  const longest = Math.max(image.width, image.height);
  if (longest > TRACE_MAX_SIDE) {
    const k = TRACE_MAX_SIDE / longest;
    const w = Math.max(1, Math.round(image.width * k));
    const h = Math.max(1, Math.round(image.height * k));
    const source = new OffscreenCanvas(image.width, image.height);
    source.getContext('2d')!.putImageData(image, 0, 0);
    const small = new OffscreenCanvas(w, h);
    const ctx = small.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error(ERRORS.traceFailed);
    ctx.drawImage(source, 0, 0, w, h);
    work = ctx.getImageData(0, 0, w, h);
  }

  const options: Record<string, unknown> = { ...TRACE_PRESETS[mode], viewbox: true, roundcoords: 1, blurradius: 0, desc: false };
  if (mode === 'bw') {
    // Las imágenes pequeñas (una firma de 240 px) se amplían antes de trazar:
    // con tan pocos píxeles los bordes saldrían a escalones.
    const side = Math.max(work.width, work.height);
    if (side < 1000) {
      const k = Math.min(4, 1000 / side);
      const w2 = Math.round(work.width * k);
      const h2 = Math.round(work.height * k);
      const src = new OffscreenCanvas(work.width, work.height);
      src.getContext('2d')!.putImageData(work, 0, 0);
      const big = new OffscreenCanvas(w2, h2);
      const bctx = big.getContext('2d', { willReadFrequently: true });
      if (!bctx) throw new Error(ERRORS.traceFailed);
      bctx.imageSmoothingQuality = 'high';
      bctx.drawImage(src, 0, 0, w2, h2);
      work = bctx.getImageData(0, 0, w2, h2);
      options.pathomit = Math.round((options.pathomit as number) * k);
    }
    work = toInk(work);
    options.pal = [
      { r: 255, g: 255, b: 255, a: 0 },
      { r: 0, g: 0, b: 0, a: 255 },
    ];
  }
  if (mode === 'logo') {
    const pal = dominantPalette(work);
    if (pal.length >= 2) options.pal = pal;
  }

  let svg: string;
  try {
    svg = ImageTracer.imagedataToSVG(work, options);
  } catch {
    throw new Error(ERRORS.traceFailed);
  }
  if (!svg.includes('<svg')) throw new Error(ERRORS.traceFailed);

  // Las capas transparentes (el papel en modo blanco y negro) no aportan nada.
  svg = svg.replace(/<path [^>]*opacity="0"[^>]*\/>/g, '');
  svg = svg.replace('<svg ', `<svg width="${image.width}" height="${image.height}" `);
  return new Blob([svg], { type: FORMATS.svg.mime });
}

/** Codifica una imagen ya descodificada al formato de destino. */
export async function encode(
  image: ImageData,
  format: FormatId,
  { quality = 80, background = '#ffffff', optimise = false, vectorMode = 'logo' }: EncodeOptions = {},
): Promise<Blob> {
  const target = FORMATS[format];
  const source = !target.alpha && hasAlphaPixels(image) ? flatten(image, background) : image;

  switch (format) {
    case 'png':
      return encodePng(source, optimise);
    case 'jpg':
      return optimise ? encodeJpgCompressed(source) : encodeNative(source, format, quality);
    case 'webp':
      return optimise ? encodeWebpCompressed(source) : encodeNative(source, format, quality);
    case 'avif':
      return encodeAvif(source, optimise ? COMPRESS.avif : quality);
    case 'gif':
      return encodeGif(source);
    case 'tiff':
      return encodeTiff(source);
    case 'bmp':
      return encodeBmp(source);
    case 'svg':
      return encodeSvg(source, vectorMode);
    default:
      throw new Error(ERRORS.unsupported);
  }
}
