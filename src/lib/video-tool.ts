/** Controlador de la herramienta de compresión de vídeo (un archivo cada vez). */
import { MAX_VIDEO_BYTES, formatBytes } from './limits';
import {
  ConversionCanceledError,
  VideoError,
  compressVideo,
  supportsVideoCompression,
  type CompressHandle,
  type VideoLevel,
} from './video-compress';

const EXT = /\.(mp4|m4v|mov|webm|mkv)$/i;

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function outName(name: string): string {
  return name.replace(/\.[^.]+$/, '') + '-comprimido.mp4';
}

function setup(root: HTMLElement): void {
  const q = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const dropzone = q('[data-dropzone]');
  const input = q<HTMLInputElement>('[data-file-input]');
  const pick = q('[data-pick]');
  const alertBox = q('[data-alert]');
  const job = q('[data-job]');
  const nameEl = q('[data-name]');
  const metaEl = q('[data-meta]');
  const bar = q('[data-bar]');
  const barWrap = q('[data-bar-wrap]');
  const statusEl = q('[data-status]');
  const cancelBtn = q<HTMLButtonElement>('[data-cancel]');
  const downloadBtn = q<HTMLButtonElement>('[data-download]');
  const resetBtn = q<HTMLButtonElement>('[data-reset]');
  const moreBox = q<HTMLInputElement>('[data-more]');

  let handle: CompressHandle | null = null;
  let busy = false;
  let result: Blob | null = null;
  let resultName = '';

  const showAlert = (msg: string) => {
    alertBox.textContent = msg;
    alertBox.classList.remove('hidden');
    alertBox.classList.add('flex');
  };
  const clearAlert = () => {
    alertBox.textContent = '';
    alertBox.classList.add('hidden');
    alertBox.classList.remove('flex');
  };

  if (!supportsVideoCompression()) {
    showAlert(
      'Tu navegador no admite la compresión de vídeo local (WebCodecs). Usa Chrome, Edge o una versión reciente de Safari en ordenador o móvil.',
    );
    dropzone.classList.add('opacity-50', 'pointer-events-none');
  }

  const reset = () => {
    handle = null;
    busy = false;
    result = null;
    job.classList.add('hidden');
    dropzone.classList.remove('hidden');
    root.querySelector('[data-levels-box]')?.classList.remove('hidden');
    input.value = '';
  };
  resetBtn.addEventListener('click', reset);
  cancelBtn.addEventListener('click', () => handle?.cancel());
  downloadBtn.addEventListener('click', () => result && download(result, resultName));

  async function run(file: File) {
    clearAlert();
    if (!EXT.test(file.name) && !file.type.startsWith('video/')) {
      return showAlert('El archivo no es un vídeo admitido. Usa MP4, MOV, WebM o MKV.');
    }
    if (file.size > MAX_VIDEO_BYTES) {
      return showAlert(`El vídeo supera los ${MAX_VIDEO_BYTES / 1024 / 1024} MB permitidos (pesa ${formatBytes(file.size)}).`);
    }

    busy = true;
    result = null;
    dropzone.classList.add('hidden');
    root.querySelector('[data-levels-box]')?.classList.add('hidden');
    job.classList.remove('hidden');
    nameEl.textContent = file.name;
    const level: VideoLevel = moreBox.checked ? 'more' : 'auto';
    metaEl.textContent = `${formatBytes(file.size)} · ${moreBox.checked ? 'Reducir más (pesa menos, menos nítido)' : 'Automático (conserva la calidad)'}`;
    barWrap.classList.remove('hidden');
    bar.style.width = '0%';
    statusEl.textContent = 'Comprimiendo… 0%';
    statusEl.className = 'text-body-md text-muted';
    cancelBtn.classList.remove('hidden');
    downloadBtn.classList.add('hidden');
    resetBtn.classList.add('hidden');
    job.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });

    const started = performance.now();
    handle = compressVideo(file, level, (p) => {
      const pct = Math.round(p * 100);
      bar.style.width = `${pct}%`;
      let eta = '';
      const elapsed = (performance.now() - started) / 1000;
      if (p > 0.03 && elapsed > 3) {
        const left = Math.round((elapsed / p) * (1 - p));
        eta = left >= 60 ? ` · quedan unos ${Math.ceil(left / 60)} min` : ` · quedan unos ${Math.max(left, 1)} s`;
      }
      statusEl.textContent = `Comprimiendo… ${pct}%${eta} · Mantén esta pestaña abierta`;
    });

    try {
      const res = await handle.promise;
      result = res.blob;
      resultName = res.unchanged ? file.name : outName(file.name);
      bar.style.width = '100%';
      const saved = file.size - res.blob.size;
      statusEl.className = 'text-body-md text-ink';
      statusEl.textContent = res.unchanged
        ? level === 'auto'
          ? 'Este vídeo ya está muy optimizado: comprimirlo sin perder calidad ahorraría menos de un 10 %, así que se conserva el original. Si necesitas que pese menos, marca «Reducir más» y vuelve a probar.'
          : 'Este vídeo ya estaba muy optimizado: se conserva el original (el resultado pesaba más).'
        : `${formatBytes(file.size)} → ${formatBytes(res.blob.size)} · Has ahorrado ${formatBytes(saved)} (${Math.round((saved / file.size) * 100)}%) · ${res.height}p, ${Math.round(res.fps)} fps`;
      downloadBtn.classList.remove('hidden');
      downloadBtn.querySelector('span')!.textContent = res.unchanged ? 'Descargar original' : 'Descargar MP4';
    } catch (e) {
      barWrap.classList.add('hidden');
      statusEl.className = 'text-body-md text-danger';
      statusEl.textContent =
        e instanceof ConversionCanceledError
          ? 'Compresión cancelada.'
          : e instanceof VideoError
            ? e.message
            : 'Ha ocurrido un error inesperado al comprimir el vídeo.';
    } finally {
      busy = false;
      handle = null;
      cancelBtn.classList.add('hidden');
      resetBtn.classList.remove('hidden');
    }
  }

  const take = (files: FileList | File[] | null) => {
    if (busy || !files || files.length === 0) return;
    void run(files[0]);
    if (files.length > 1) showAlert('Solo se puede comprimir un vídeo cada vez. Se ha usado el primero.');
  };

  pick.addEventListener('click', (e) => {
    e.stopPropagation();
    input.click();
  });
  dropzone.addEventListener('click', () => input.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      input.click();
    }
  });
  input.addEventListener('change', () => take(input.files));
  ['dragenter', 'dragover'].forEach((t) =>
    dropzone.addEventListener(t, (e) => {
      e.preventDefault();
      dropzone.classList.add('border-[#0058be]');
    }),
  );
  ['dragleave', 'drop'].forEach((t) =>
    dropzone.addEventListener(t, () => dropzone.classList.remove('border-[#0058be]')),
  );
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    take((e as DragEvent).dataTransfer?.files ?? null);
  });
  window.addEventListener('beforeunload', (e) => {
    if (busy) e.preventDefault();
  });
}

export function initVideoTools(): void {
  document.querySelectorAll<HTMLElement>('[data-video-tool]').forEach(setup);
}
