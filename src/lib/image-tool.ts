/**
 * Controlador de la herramienta de imágenes, compartido por la home,
 * las páginas de convertidor y el compresor.
 *
 * Toda la configuración viaja en atributos data- del contenedor, así que
 * el mismo script sirve para las tres pantallas sin duplicar código.
 */
import { convertFile } from './convert-client';
import { FORMATS, detectFormat, renameTo, type FormatId } from './formats';
import { ERRORS, MAX_FILES, MAX_FILE_BYTES, ZIP_THRESHOLD, formatBytes } from './limits';
import { zipBlobs } from './zip';

type Mode = 'convert' | 'compress';

interface Job {
  id: number;
  file: File;
  source: FormatId;
  target: FormatId;
  row: HTMLElement;
  url?: string;
  blob?: Blob;
  name?: string;
}

const ICON_IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>';
const ICON_DOWNLOAD =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
}

/** Dispara la descarga de un blob sin dejar la URL temporal colgando. */
function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setupTool(root: HTMLElement): void {
  const mode = (root.dataset.mode ?? 'convert') as Mode;
  const fixedTarget = (root.dataset.target || '') as FormatId | '';

  const dropzone = root.querySelector<HTMLElement>('[data-dropzone]');
  const input = root.querySelector<HTMLInputElement>('[data-file-input]');
  const pickButton = root.querySelector<HTMLButtonElement>('[data-pick]');
  const queueBox = root.querySelector<HTMLElement>('[data-queue]');
  const queueList = root.querySelector<HTMLElement>('[data-queue-list]');
  const queueCount = root.querySelector<HTMLElement>('[data-queue-count]');
  const clearButton = root.querySelector<HTMLButtonElement>('[data-clear]');
  const zipButton = root.querySelector<HTMLButtonElement>('[data-zip]');
  const alertBox = root.querySelector<HTMLElement>('[data-alert]');
  // Ojo: los botones de nivel también llevan data-quality (su valor), así que el
  // deslizador necesita un atributo propio o querySelector devolvería un botón.
  const slider = root.querySelector<HTMLInputElement>('[data-quality-slider]');
  const sliderValue = root.querySelector<HTMLElement>('[data-quality-value]');
  const formatChips = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-format]'));
  const levelChips = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-level]'));

  if (!dropzone || !input || !queueBox || !queueList) return;

  let target: FormatId | '' = fixedTarget || (formatChips[0]?.dataset.format as FormatId) || '';
  let quality = Number(slider?.value ?? 80);
  let counter = 0;
  const jobs: Job[] = [];

  // --- Avisos -------------------------------------------------------------

  /**
   * Varios archivos pueden fallar por motivos distintos en la misma tanda,
   * así que se muestran todos los avisos y no solo el último.
   */
  function showAlerts(messages: string[]): void {
    if (!alertBox || messages.length === 0) return;

    if (messages.length === 1) {
      alertBox.textContent = messages[0];
    } else {
      alertBox.innerHTML = `<ul class="list-disc pl-5 space-y-1">${messages
        .map((message) => `<li>${escapeHtml(message)}</li>`)
        .join('')}</ul>`;
    }

    alertBox.classList.remove('hidden');
    alertBox.classList.add('flex');
  }

  function hideAlert(): void {
    alertBox?.classList.add('hidden');
    alertBox?.classList.remove('flex');
  }

  // --- Selector de formato de salida -------------------------------------

  const CHIP_ON = 'bg-subtle text-brand border-brand';
  const CHIP_OFF = 'bg-card text-muted border-line hover:border-[#727785]';

  function paintChips(): void {
    for (const chip of formatChips) {
      const on = chip.dataset.format === target;
      chip.className = `format-chip px-4 py-1.5 rounded-full text-label-lg border transition-all duration-150 ${on ? CHIP_ON : CHIP_OFF}`;
      chip.setAttribute('aria-pressed', String(on));
    }
  }

  for (const chip of formatChips) {
    chip.addEventListener('click', () => {
      target = chip.dataset.format as FormatId;
      paintChips();
    });
  }

  if (formatChips.length) paintChips();

  // --- Calidad ------------------------------------------------------------

  const LEVEL_ON = 'border-[#0058be] bg-[#eff4ff] text-[#0058be] font-semibold';
  const LEVEL_OFF = 'border-[#c2c6d6] bg-[#ffffff] text-[#424754] hover:border-[#0058be] hover:text-[#0058be]';

  function paintLevels(): void {
    for (const chip of levelChips) {
      const on = Number(chip.dataset.quality) === quality;
      chip.className = `level-chip px-4 py-1.5 rounded-full text-[12px] leading-[16px] font-medium border transition-colors duration-150 ${on ? LEVEL_ON : LEVEL_OFF}`;
      chip.setAttribute('aria-pressed', String(on));
    }
  }

  function setQuality(value: number): void {
    quality = value;
    if (slider) slider.value = String(value);
    if (sliderValue) sliderValue.textContent = `${value}%`;
    paintLevels();
  }

  slider?.addEventListener('input', () => setQuality(Number(slider.value)));
  for (const chip of levelChips) {
    chip.addEventListener('click', () => setQuality(Number(chip.dataset.quality)));
  }
  setQuality(quality);

  // --- Cola ---------------------------------------------------------------

  function refreshQueueChrome(): void {
    const done = jobs.filter((job) => job.blob).length;
    queueBox.classList.toggle('hidden', jobs.length === 0);

    if (queueCount) {
      queueCount.textContent =
        jobs.length === 1 ? '1 archivo' : `${done} de ${jobs.length} archivos listos`;
    }

    if (zipButton) {
      const show = done >= ZIP_THRESHOLD;
      zipButton.classList.toggle('hidden', !show);
      zipButton.classList.toggle('inline-flex', show);
    }
  }

  function createRow(job: Job): HTMLElement {
    const row = document.createElement('div');
    row.className = 'p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3';

    const badge =
      mode === 'compress'
        ? FORMATS[job.target].label
        : `${FORMATS[job.source].label} → ${FORMATS[job.target].label}`;

    row.innerHTML = `
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-lg bg-subtle text-brand flex items-center justify-center shrink-0" data-thumb>${ICON_IMAGE}</div>
        <div class="min-w-0">
          <p class="text-label-lg text-ink truncate" data-name>${escapeHtml(renameTo(job.file.name, job.target))}</p>
          <div class="flex items-center gap-2 text-body-sm text-muted">
            <span>${badge}</span>
            <span aria-hidden="true">•</span>
            <span data-size>${formatBytes(job.file.size)}</span>
          </div>
        </div>
      </div>
      <div class="flex items-center gap-3 shrink-0">
        <span class="px-2.5 py-1 rounded-full bg-subtle text-brand text-label-md" data-status role="status">Procesando…</span>
        <a class="hidden items-center gap-1.5 px-4 py-1.5 rounded-lg bg-teal text-white text-label-md hover:opacity-90 transition-opacity" data-download>
          ${ICON_DOWNLOAD}<span>Descargar</span>
        </a>
      </div>`;

    return row;
  }

  function showThumbnail(job: Job, blob: Blob): void {
    const thumb = job.row.querySelector<HTMLElement>('[data-thumb]');
    if (!thumb) return;

    // Los formatos que el navegador no sabe pintar se quedan con el icono.
    if (!FORMATS[job.target].nativeDecode) return;

    job.url = URL.createObjectURL(blob);
    thumb.innerHTML = `<img src="${job.url}" alt="" class="w-10 h-10 rounded-lg object-cover" />`;
  }

  function markDone(job: Job, blob: Blob, unchanged = false): void {
    job.blob = blob;
    job.name = renameTo(job.file.name, job.target);

    const status = job.row.querySelector<HTMLElement>('[data-status]');
    const link = job.row.querySelector<HTMLAnchorElement>('[data-download]');
    const size = job.row.querySelector<HTMLElement>('[data-size]');

    if (size) {
      if (unchanged) {
        size.innerHTML = `${formatBytes(blob.size)} <span class="text-muted">· ya estaba optimizada, se conserva el original</span>`;
      } else {
        const percent = Math.round(((job.file.size - blob.size) / job.file.size) * 100);
        const change =
          percent >= 1
            ? `<span class="text-teal font-semibold">−${percent}%</span>`
            : percent <= -1
              ? `<span class="text-muted">+${Math.abs(percent)}%</span>`
              : '<span class="text-muted">mismo peso</span>';
        size.innerHTML = `${formatBytes(job.file.size)} → ${formatBytes(blob.size)} ${change}`;
      }
    }

    status?.remove();
    showThumbnail(job, blob);

    if (link) {
      link.classList.remove('hidden');
      link.classList.add('inline-flex');
      link.addEventListener('click', (event) => {
        event.preventDefault();
        download(blob, job.name as string);
      });
      link.href = '#';
    }

    refreshQueueChrome();
  }

  function markFailed(job: Job, message: string): void {
    const status = job.row.querySelector<HTMLElement>('[data-status]');
    if (!status) return;
    status.className = 'px-2.5 py-1 rounded-full bg-danger-soft text-danger text-label-md';
    status.textContent = message;
  }

  async function run(job: Job): Promise<void> {
    try {
      const result = await convertFile(
        job.file,
        job.source,
        job.target,
        quality,
        mode === 'compress',
      );
      markDone(job, result.blob, result.unchanged);
    } catch (error) {
      markFailed(job, error instanceof Error ? error.message : ERRORS.decodeFailed);
      refreshQueueChrome();
    }
  }

  // --- Entrada de archivos ------------------------------------------------

  function addFiles(list: FileList | File[]): void {
    hideAlert();

    const before = jobs.length;
    const incoming = Array.from(list);
    const room = MAX_FILES - jobs.length;
    const messages: string[] = [];

    if (room <= 0) {
      showAlerts([ERRORS.tooManyFiles]);
      return;
    }

    const accepted = incoming.slice(0, room);
    if (incoming.length > accepted.length) messages.push(ERRORS.tooManyFiles);

    for (const file of accepted) {
      const source = detectFormat(file);

      if (!source) {
        messages.push(`«${file.name}»: ${ERRORS.notAnImage}`);
        continue;
      }

      if (file.size > MAX_FILE_BYTES) {
        messages.push(`«${file.name}»: ${ERRORS.tooLarge}`);
        continue;
      }

      const jobTarget = (mode === 'compress' ? source : target || source) as FormatId;
      const job: Job = { id: ++counter, file, source, target: jobTarget, row: document.createElement('div') };
      job.row = createRow(job);

      jobs.push(job);
      queueList.appendChild(job.row);
      void run(job);
    }

    showAlerts(messages);
    refreshQueueChrome();

    // Lleva la vista a los resultados para que el usuario vea el progreso y
    // el botón de descarga sin tener que buscarlos.
    if (jobs.length > before) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame(() =>
        queueBox.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }),
      );
    }
  }

  // --- Eventos de la zona de arrastre -------------------------------------

  pickButton?.addEventListener('click', (event) => {
    event.stopPropagation();
    input.click();
  });

  dropzone.addEventListener('click', () => input.click());

  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      input.click();
    }
  });

  input.addEventListener('change', () => {
    if (input.files?.length) addFiles(input.files);
    input.value = '';
  });

  let dragDepth = 0;

  function paintDrag(active: boolean): void {
    dropzone.classList.toggle('border-[#0058be]', active);
    dropzone.classList.toggle('bg-subtle', active);
  }

  dropzone.addEventListener('dragenter', (event) => {
    event.preventDefault();
    dragDepth++;
    paintDrag(true);
  });

  dropzone.addEventListener('dragover', (event) => event.preventDefault());

  dropzone.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) paintDrag(false);
  });

  dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    dragDepth = 0;
    paintDrag(false);
    if (event.dataTransfer?.files.length) addFiles(event.dataTransfer.files);
  });

  // Pegar una captura directamente desde el portapapeles.
  document.addEventListener('paste', (event) => {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length) addFiles(files);
  });

  // --- Limpiar y descargar todo -------------------------------------------

  clearButton?.addEventListener('click', () => {
    for (const job of jobs) {
      if (job.url) URL.revokeObjectURL(job.url);
    }
    jobs.length = 0;
    queueList.innerHTML = '';
    hideAlert();
    refreshQueueChrome();
  });

  zipButton?.addEventListener('click', async () => {
    const ready = jobs.filter((job): job is Job & { blob: Blob; name: string } => Boolean(job.blob));
    if (!ready.length) return;

    const label = zipButton.textContent;
    zipButton.disabled = true;
    zipButton.textContent = 'Preparando .zip…';

    try {
      const blob = await zipBlobs(ready.map((job) => ({ name: job.name, blob: job.blob })));
      download(blob, 'pixelcraft.zip');
    } catch {
      showAlerts(['No se ha podido crear el .zip. Prueba a descargar los archivos uno a uno.']);
    } finally {
      zipButton.disabled = false;
      zipButton.textContent = label;
    }
  });

  refreshQueueChrome();
}

export function initImageTools(): void {
  for (const root of document.querySelectorAll<HTMLElement>('[data-image-tool]')) {
    setupTool(root);
  }
}
