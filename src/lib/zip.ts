/** Empaquetado en .zip de los resultados, en el propio navegador. */
import { zip } from 'fflate';

export interface ZipEntry {
  name: string;
  blob: Blob;
}

/** Evita que dos resultados con el mismo nombre se pisen dentro del zip. */
function uniqueNames(entries: ZipEntry[]): Map<string, ZipEntry> {
  const used = new Map<string, number>();
  const result = new Map<string, ZipEntry>();

  for (const entry of entries) {
    const seen = used.get(entry.name) ?? 0;
    used.set(entry.name, seen + 1);

    if (seen === 0) {
      result.set(entry.name, entry);
      continue;
    }

    const dot = entry.name.lastIndexOf('.');
    const base = dot > 0 ? entry.name.slice(0, dot) : entry.name;
    const ext = dot > 0 ? entry.name.slice(dot) : '';
    result.set(`${base}-${seen}${ext}`, entry);
  }

  return result;
}

/**
 * Crea el .zip sin recomprimir: las imágenes ya están comprimidas, así que
 * el nivel 0 ahorra segundos de espera sin coste en tamaño.
 */
export async function zipBlobs(entries: ZipEntry[]): Promise<Blob> {
  const named = uniqueNames(entries);
  const files: Record<string, [Uint8Array, { level: 0 }]> = {};

  for (const [name, entry] of named) {
    files[name] = [new Uint8Array(await entry.blob.arrayBuffer()), { level: 0 }];
  }

  return new Promise<Blob>((resolve, reject) => {
    zip(files, { level: 0 }, (error, data) => {
      if (error) reject(error);
      else resolve(new Blob([data], { type: 'application/zip' }));
    });
  });
}
