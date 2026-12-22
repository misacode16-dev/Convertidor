import { MAX_PIXELS } from './limits';

/**
 * OCR en el navegador con Tesseract.js.
 *
 * El motor (trabajador, WebAssembly y datos de idioma) se sirve desde nuestro
 * propio dominio (`/ocr/…`, copiado por scripts/copy-ocr-assets.mjs): nada se
 * pide a un CDN externo, así que la imagen del usuario no sale de su dispositivo.
 * Todo se carga solo la primera vez que se pulsa «Extraer texto».
 */

export type OcrLanguage = 'spa' | 'eng' | 'spa+eng';

export const OCR_LANGUAGES: { id: OcrLanguage; label: string }[] = [
  { id: 'spa', label: 'Español' },
  { id: 'eng', label: 'Inglés' },
  { id: 'spa+eng', label: 'Español e inglés' },
];

export type OcrPhase = 'engine' | 'language' | 'reading';

export interface OcrProgress {
  phase: OcrPhase;
  /** 0–1 dentro de la fase. */
  progress: number;
}

export interface OcrResult {
  text: string;
  /** Confianza media de Tesseract, 0–100. */
  confidence: number;
}

export class OcrError extends Error {}
export class OcrCancelled extends Error {
  constructor() {
    super('cancelled');
  }
}

/** Lado máximo al que se reduce una imagen: más grande solo hace el OCR más lento. */
const MAX_SIDE = 3500;
/** Las imágenes pequeñas se amplían hasta este lado: el texto de pocos píxeles se lee mal. */
const TARGET_SIDE = 1600;
const MAX_UPSCALE = 3;

type TesseractWorker = {
  recognize: (image: unknown, options?: object, output?: object) => Promise<{ data: { text: string; confidence: number } }>;
  terminate: () => Promise<unknown>;
};

let worker: TesseractWorker | null = null;
let workerLanguage: OcrLanguage | null = null;
let creating: Promise<TesseractWorker> | null = null;
let listener: ((progress: OcrProgress) => void) | null = null;
let cancelled = false;

/** Traduce los mensajes internos de Tesseract a las tres fases que ve el usuario. */
function handleLog(message: { status: string; progress: number }): void {
  if (!listener) return;
  const status = message.status;
  const progress = Number.isFinite(message.progress) ? message.progress : 0;
  if (status.includes('loading tesseract core') || status.includes('initializing tesseract')) {
    listener({ phase: 'engine', progress });
  } else if (status.includes('language') || status.includes('initializing api')) {
    listener({ phase: 'language', progress });
  } else if (status.includes('recognizing')) {
    listener({ phase: 'reading', progress });
  }
}

async function getWorker(language: OcrLanguage): Promise<TesseractWorker> {
  if (worker && workerLanguage === language) return worker;
  if (creating && workerLanguage === language) return creating;

  await stopWorker();
  workerLanguage = language;

  creating = (async () => {
    const mod = (await import('tesseract.js')) as unknown as {
      createWorker?: Function;
      default?: { createWorker: Function };
    };
    const createWorker = mod.createWorker ?? mod.default!.createWorker;
    const base = `${location.origin}/ocr`;
    // OEM 1 = solo LSTM: el motor moderno y el que traen los datos «best_int».
    const created = (await createWorker(language.split('+'), 1, {
      workerPath: `${base}/worker.min.js`,
      corePath: `${base}/core`,
      langPath: `${base}/lang`,
      gzip: true,
      logger: handleLog,
    })) as TesseractWorker;
    worker = created;
    return created;
  })();

  try {
    return await creating;
  } catch (error) {
    worker = null;
    workerLanguage = null;
    throw new OcrError('No se ha podido cargar el motor de lectura. Comprueba tu conexión e inténtalo de nuevo.');
  } finally {
    creating = null;
  }
}

async function stopWorker(): Promise<void> {
  const current = worker;
  worker = null;
  workerLanguage = null;
  if (current) {
    try {
      await current.terminate();
    } catch {
      // Ya estaba parado.
    }
  }
}

/** Cancela la lectura en curso. Se vuelve a crear el motor en el siguiente uso. */
export async function cancelOcr(): Promise<void> {
  cancelled = true;
  await stopWorker();
}

// --- Preparación de la imagen ------------------------------------------------

/** Estira el contraste: el 1 % más oscuro pasa a negro y el 1 % más claro a blanco. */
function autoLevels(image: ImageData): void {
  const { data } = image;
  const hist = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) {
    hist[Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])]++;
  }
  const total = data.length / 4;
  const cut = total * 0.01;
  let low = 0;
  let high = 255;
  for (let sum = 0; low < 255; low++) {
    sum += hist[low];
    if (sum > cut) break;
  }
  for (let sum = 0; high > 0; high--) {
    sum += hist[high];
    if (sum > cut) break;
  }
  if (high - low < 20) return; // Casi plana: estirarla solo amplificaría el ruido.
  const scale = 255 / (high - low);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.max(0, Math.min(255, (data[i] - low) * scale));
    data[i + 1] = Math.max(0, Math.min(255, (data[i + 1] - low) * scale));
    data[i + 2] = Math.max(0, Math.min(255, (data[i + 2] - low) * scale));
  }
}

/** Dibuja la imagen (respetando la orientación EXIF) a un tamaño apto para OCR. */
export async function prepareImage(file: File, enhance: boolean): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new OcrError('No se ha podido leer la imagen. Puede estar dañada o usar un formato poco común.');
  }

  try {
    if (bitmap.width * bitmap.height > MAX_PIXELS) {
      throw new OcrError('La imagen tiene demasiados píxeles para procesarla en el navegador.');
    }
    const longest = Math.max(bitmap.width, bitmap.height);
    let scale = 1;
    if (longest > MAX_SIDE) scale = MAX_SIDE / longest;
    else if (longest < TARGET_SIDE) scale = Math.min(MAX_UPSCALE, TARGET_SIDE / longest);

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new OcrError('No se ha podido preparar la imagen.');
    // Fondo blanco: un PNG transparente con texto negro se leería como un bloque negro.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    if (enhance) {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      autoLevels(pixels);
      ctx.putImageData(pixels, 0, 0);
    }
    return canvas;
  } finally {
    bitmap.close();
  }
}

// --- Reconocimiento --------------------------------------------------------------

export async function recognize(
  file: File,
  language: OcrLanguage,
  enhance: boolean,
  onProgress: (progress: OcrProgress) => void,
): Promise<OcrResult> {
  cancelled = false;
  listener = onProgress;
  try {
    const canvas = await prepareImage(file, enhance);
    if (cancelled) throw new OcrCancelled();

    const engine = await getWorker(language);
    if (cancelled) throw new OcrCancelled();

    const result = await engine.recognize(canvas, {}, { text: true });
    if (cancelled) throw new OcrCancelled();

    return {
      text: result.data.text.replace(/\s+$/g, ''),
      confidence: Math.round(result.data.confidence ?? 0),
    };
  } catch (error) {
    // Al cancelar se termina el trabajador y la promesa pendiente falla: no es un error real.
    if (cancelled) throw new OcrCancelled();
    if (error instanceof OcrError) throw error;
    throw new OcrError('No se ha podido leer el texto de esta imagen.');
  } finally {
    listener = null;
  }
}
