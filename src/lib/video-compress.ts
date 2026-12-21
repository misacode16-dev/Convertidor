/**
 * Cliente de la compresión de vídeo (WebCodecs + Mediabunny en un Web Worker).
 * Entrada: MP4, MOV, WebM o MKV. Salida: siempre MP4 (H.264 + AAC).
 */
/** `auto` conserva la nitidez; `more` baja la resolución para ahorrar más. */
export type VideoLevel = 'auto' | 'more';

export interface VideoResult {
  blob: Blob;
  /** true si el resultado no mejoraba el original y se conserva este. */
  unchanged: boolean;
  durationSeconds: number;
  width: number;
  height: number;
  fps: number;
}

export class VideoError extends Error {}
export class ConversionCanceledError extends Error {}

export function supportsVideoCompression(): boolean {
  return (
    typeof Worker !== 'undefined' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoDecoder !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof AudioDecoder !== 'undefined'
  );
}

export interface CompressHandle {
  promise: Promise<VideoResult>;
  cancel: () => void;
}

export function compressVideo(file: File, level: VideoLevel, onProgress: (fraction: number) => void): CompressHandle {
  const worker = new Worker(new URL('./video-worker.ts', import.meta.url), { type: 'module' });
  let reject: (e: Error) => void;

  const promise = new Promise<VideoResult>((res, rej) => {
    reject = rej;
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'progress') onProgress(m.value);
      else if (m.type === 'done') {
        const blob = new Blob([m.buffer], { type: 'video/mp4' });
        worker.terminate();
        const base = { durationSeconds: m.duration, width: m.width, height: m.height, fps: m.fps };
        res(blob.size >= file.size * (level === 'auto' ? 0.9 : 1) ? { blob: file, unchanged: true, ...base } : { blob, unchanged: false, ...base });
      } else if (m.type === 'canceled') {
        worker.terminate();
        rej(new ConversionCanceledError());
      } else if (m.type === 'error') {
        worker.terminate();
        rej(new VideoError(m.message));
      }
    };
    worker.onerror = () => {
      worker.terminate();
      rej(new VideoError('Ha fallado la compresión del vídeo.'));
    };
    worker.postMessage({ type: 'start', file, level });
  });

  return {
    promise,
    cancel: () => {
      worker.postMessage({ type: 'cancel' });
      // Si el worker no responde en 3 s, lo cortamos.
      setTimeout(() => {
        worker.terminate();
        reject(new ConversionCanceledError());
      }, 3000);
    },
  };
}
