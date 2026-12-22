/**
 * Web Worker de conversión. Descodificar y codificar una imagen de 50 MB
 * bloquea el hilo principal varios segundos, así que todo ocurre aquí.
 */
import { decodeToImageData } from './decode';
import { encode, type VectorMode } from './encode';
import type { FormatId } from './formats';
import { ERRORS } from './limits';

export interface ConvertRequest {
  id: string;
  file: File;
  source: FormatId;
  target: FormatId;
  quality?: number;
  /** Modo compresión: recomprime el PNG sin pérdida con oxipng. */
  optimise?: boolean;
  /** Tipo de imagen al vectorizar a SVG. */
  vectorMode?: VectorMode;
}

export type ConvertResponse =
  | {
      id: string;
      ok: true;
      blob: Blob;
      bytesOut: number;
      width: number;
      height: number;
      /** El original ya estaba mejor comprimido: se devuelve tal cual. */
      unchanged: boolean;
    }
  | { id: string; ok: false; error: string };

self.addEventListener('message', async (event: MessageEvent<ConvertRequest>) => {
  const { id, file, source, target, quality, optimise, vectorMode } = event.data;

  try {
    const image = await decodeToImageData(file, source);
    const encoded = await encode(image, target, { quality, optimise, vectorMode });

    // Comprimir no debe engordar el archivo. Si con esta calidad el resultado
    // sale más grande que el original (pasa al subir mucho la calidad sobre un
    // JPG ya comprimido), devolvemos el original y lo decimos.
    const grew = optimise && encoded.size >= file.size;
    const blob = grew ? file.slice(0, file.size, file.type) : encoded;

    const response: ConvertResponse = {
      id,
      ok: true,
      blob,
      bytesOut: blob.size,
      width: image.width,
      height: image.height,
      unchanged: grew,
    };
    self.postMessage(response);
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : ERRORS.decodeFailed;
    self.postMessage({ id, ok: false, error: message } satisfies ConvertResponse);
  }
});
