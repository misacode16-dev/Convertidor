/**
 * Cliente del worker de conversión para el hilo principal.
 * Mantiene un único worker y reparte las respuestas por id de petición.
 */
import type { VectorMode } from './encode';
import type { FormatId } from './formats';
import { ERRORS } from './limits';
import type { ConvertRequest, ConvertResponse } from './worker';

export interface ConvertResult {
  blob: Blob;
  bytesOut: number;
  width: number;
  height: number;
  /** El original ya estaba mejor comprimido: se devuelve tal cual. */
  unchanged: boolean;
}

type Pending = {
  resolve: (result: ConvertResult) => void;
  reject: (error: Error) => void;
};

let worker: Worker | null = null;
const pending = new Map<string, Pending>();
let counter = 0;

function getWorker(): Worker {
  if (worker) return worker;

  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

  worker.addEventListener('message', (event: MessageEvent<ConvertResponse>) => {
    const entry = pending.get(event.data.id);
    if (!entry) return;
    pending.delete(event.data.id);

    if (event.data.ok) {
      const { blob, bytesOut, width, height, unchanged } = event.data;
      entry.resolve({ blob, bytesOut, width, height, unchanged });
    } else {
      entry.reject(new Error(event.data.error));
    }
  });

  // Si el worker se cae (memoria agotada con una imagen enorme, por ejemplo)
  // no dejamos promesas colgadas: se rechazan y se crea uno nuevo al siguiente uso.
  worker.addEventListener('error', () => {
    for (const entry of pending.values()) entry.reject(new Error(ERRORS.decodeFailed));
    pending.clear();
    worker?.terminate();
    worker = null;
  });

  return worker;
}

/** Convierte un archivo y devuelve el resultado. Nunca sale del navegador. */
export function convertFile(
  file: File,
  source: FormatId,
  target: FormatId,
  quality?: number,
  optimise?: boolean,
  vectorMode?: VectorMode,
): Promise<ConvertResult> {
  const id = `job-${++counter}`;
  const request: ConvertRequest = { id, file, source, target, quality, optimise, vectorMode };

  return new Promise<ConvertResult>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage(request);
  });
}
