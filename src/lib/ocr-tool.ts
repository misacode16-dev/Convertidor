import { ERRORS, MAX_FILES, MAX_FILE_BYTES, formatBytes } from './limits';
import { OcrCancelled, OcrError, cancelOcr, recognize, type OcrLanguage, type OcrProgress } from './ocr';

type JobState = 'queued' | 'running' | 'done' | 'failed';

interface Job {
  file: File;
  state: JobState;
  card: HTMLElement;
  /** Ajustes con los que se leyó, para saber si el usuario los ha cambiado después. */
  language?: OcrLanguage;
  enhance?: boolean;
  text: string;
  thumbUrl: string;
}

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|avif|gif|bmp)$/i;

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const textBlob = (text: string) => new Blob([text], { type: 'text/plain;charset=utf-8' });
const baseName = (name: string) => name.replace(/\.[^.]+$/, '') || 'texto';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Sin permiso del portapapeles (p. ej. HTTP): se usa el método antiguo.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export function initOcrTool(): void {
  const root = document.querySelector<HTMLElement>('[data-ocr-tool]');
  if (!root) return;

  const dropzone = root.querySelector<HTMLElement>('[data-dropzone]')!;
  const fileInput = root.querySelector<HTMLInputElement>('[data-file-input]')!;
  const pick = root.querySelector<HTMLButtonElement>('[data-pick]')!;
  const alertBox = root.querySelector<HTMLElement>('[data-alert]')!;
  const results = root.querySelector<HTMLElement>('[data-results]')!;
  const list = root.querySelector<HTMLElement>('[data-list]')!;
  const title = root.querySelector<HTMLElement>('[data-results-title]')!;
  const enhanceBox = root.querySelector<HTMLInputElement>('[data-enhance]')!;
  const langButtons = root.querySelectorAll<HTMLElement>('[data-lang]');
  const rereadButton = root.querySelector<HTMLButtonElement>('[data-reread]')!;
  const copyAllButton = root.querySelector<HTMLButtonElement>('[data-copy-all]')!;
  const downloadAllButton = root.querySelector<HTMLButtonElement>('[data-download-all]')!;
  const cancelButton = root.querySelector<HTMLButtonElement>('[data-cancel]')!;
  const clearButton = root.querySelector<HTMLButtonElement>('[data-clear]')!;

  let language: OcrLanguage = 'spa';
  const jobs: Job[] = [];
  let running = false;
  let generation = 0;

  // --- Avisos ------------------------------------------------------------------

  function showAlerts(messages: string[]): void {
    if (messages.length === 0) return;
    if (messages.length === 1) alertBox.textContent = messages[0];
    else {
      alertBox.replaceChildren();
      const ul = document.createElement('ul');
      ul.className = 'list-disc pl-5 space-y-1';
      messages.forEach((m) => {
        const li = document.createElement('li');
        li.textContent = m;
        ul.appendChild(li);
      });
      alertBox.appendChild(ul);
    }
    alertBox.classList.remove('hidden');
    alertBox.classList.add('flex');
  }

  function hideAlert(): void {
    alertBox.classList.add('hidden');
    alertBox.classList.remove('flex');
  }

  // --- Tarjetas --------------------------------------------------------------------

  function createCard(file: File, thumbUrl: string): HTMLElement {
    const card = document.createElement('article');
    card.className = 'bg-card border border-line rounded-xl p-5 space-y-3';
    card.innerHTML = `
      <div class="flex items-center gap-3">
        <img class="w-12 h-12 rounded-lg object-cover bg-subtle shrink-0" alt="" data-thumb />
        <div class="min-w-0 flex-1">
          <p class="text-label-lg text-ink truncate" data-name></p>
          <p class="text-label-md text-muted" data-meta></p>
        </div>
      </div>
      <div class="h-2 rounded-full bg-[#e6eeff] overflow-hidden" data-bar-wrap>
        <div class="h-full bg-brand transition-[width] duration-200" style="width:0%" data-bar></div>
      </div>
      <p class="text-body-md text-muted" data-status aria-live="polite"></p>
      <div class="hidden space-y-3" data-output>
        <textarea class="w-full rounded-lg border border-line bg-card px-3.5 py-3 text-body-md text-ink font-[inherit] focus:outline-2 focus:outline-[#0058be] focus:border-[#0058be]" rows="8" data-text></textarea>
        <p class="hidden rounded-lg bg-[#fff4e5] text-[#7a4a00] px-3.5 py-2.5 text-label-md" data-warn></p>
        <div class="flex flex-wrap gap-2">
          <button class="px-4 py-2 rounded-lg bg-brand text-white text-label-lg hover:bg-brand-strong transition-colors" data-copy type="button">Copiar texto</button>
          <button class="px-4 py-2 rounded-lg border border-line text-label-lg text-ink hover:border-[#0058be] hover:text-[#0058be] transition-colors" data-save type="button">Descargar .txt</button>
        </div>
      </div>`;
    (card.querySelector('[data-thumb]') as HTMLImageElement).src = thumbUrl;
    card.querySelector('[data-name]')!.textContent = file.name;
    card.querySelector('[data-meta]')!.textContent = formatBytes(file.size);
    return card;
  }

  const q = <T extends HTMLElement>(card: HTMLElement, selector: string) => card.querySelector<T>(selector)!;

  function setStatus(job: Job, message: string, progress?: number): void {
    q(job.card, '[data-status]').textContent = message;
    if (progress !== undefined) q(job.card, '[data-bar]').style.width = `${Math.round(progress * 100)}%`;
  }

  function describe(progress: OcrProgress): { text: string; value: number } {
    const percent = Math.round(progress.progress * 100);
    switch (progress.phase) {
      case 'engine':
        return { text: `Descargando el motor de lectura (solo la primera vez)… ${percent}%`, value: progress.progress * 0.3 };
      case 'language':
        return { text: `Cargando el idioma (solo la primera vez)… ${percent}%`, value: 0.3 + progress.progress * 0.2 };
      case 'reading':
        return { text: `Leyendo el texto… ${percent}%`, value: 0.5 + progress.progress * 0.5 };
    }
  }

  function showResult(job: Job, text: string, confidence: number): void {
    job.text = text;
    q(job.card, '[data-bar-wrap]').classList.add('hidden');
    const output = q(job.card, '[data-output]');
    output.classList.remove('hidden');
    q<HTMLTextAreaElement>(job.card, '[data-text]').value = text;
    const warn = q(job.card, '[data-warn]');

    if (!text.trim()) {
      setStatus(job, 'No se ha encontrado texto en esta imagen.');
      warn.textContent = 'Prueba con una imagen más nítida, más grande o con más luz. Si está escrita a mano, esta herramienta no la lee bien.';
      warn.classList.remove('hidden');
      return;
    }

    const words = text.trim().split(/\s+/).length;
    setStatus(job, `${words} ${words === 1 ? 'palabra' : 'palabras'} · confianza ${confidence}%`);
    if (confidence < 60) {
      warn.textContent = 'La lectura tiene poca confianza: revisa el texto. Una imagen más nítida, recortada y bien iluminada mejora mucho el resultado.';
      warn.classList.remove('hidden');
    } else {
      warn.classList.add('hidden');
    }
  }

  // --- Cola ---------------------------------------------------------------------

  function refreshChrome(): void {
    const done = jobs.filter((j) => j.state === 'done' && j.text.trim());
    const pending = jobs.filter((j) => j.state === 'queued' || j.state === 'running').length;
    results.classList.toggle('hidden', jobs.length === 0);
    title.textContent = jobs.length === 1 ? 'Resultado' : `Resultados (${jobs.length})`;
    copyAllButton.classList.toggle('hidden', done.length < 2);
    downloadAllButton.classList.toggle('hidden', done.length < 2);
    cancelButton.classList.toggle('hidden', pending === 0);
    const stale = jobs.some((j) => j.state === 'done' && (j.language !== language || j.enhance !== enhanceBox.checked));
    rereadButton.classList.toggle('hidden', !(stale && pending === 0));
  }

  /**
   * Cada cancelación sube `generation`. Si un trabajador destruido nunca llega a
   * responder, su bucle se queda colgado sin tocar nada y la cola nueva sigue
   * sin bloquearse.
   */
  async function processQueue(): Promise<void> {
    if (running) return;
    running = true;
    const gen = generation;
    try {
      for (const job of jobs) {
        if (gen !== generation) return;
        if (job.state !== 'queued') continue;
        job.state = 'running';
        q(job.card, '[data-bar-wrap]').classList.remove('hidden');
        setStatus(job, 'Preparando la imagen…', 0.02);
        refreshChrome();
        try {
          job.language = language;
          job.enhance = enhanceBox.checked;
          const result = await recognize(job.file, language, enhanceBox.checked, (progress) => {
            if (gen !== generation) return;
            const { text, value } = describe(progress);
            setStatus(job, text, value);
          });
          if (gen !== generation) return;
          job.state = 'done';
          showResult(job, result.text, result.confidence);
        } catch (error) {
          if (gen !== generation || error instanceof OcrCancelled) return;
          job.state = 'failed';
          q(job.card, '[data-bar-wrap]').classList.add('hidden');
          const status = q(job.card, '[data-status]');
          status.textContent = error instanceof OcrError ? error.message : ERRORS.decodeFailed;
          status.className = 'px-3 py-2 rounded-lg bg-danger-soft text-danger text-body-md';
        }
        refreshChrome();
      }
    } finally {
      if (gen === generation) {
        running = false;
        refreshChrome();
      }
    }
  }

  /** Para la lectura en curso y marca lo pendiente como cancelado. */
  async function abortAll(): Promise<void> {
    generation++;
    running = false;
    jobs.forEach((job) => {
      if (job.state === 'queued' || job.state === 'running') {
        job.state = 'failed';
        q(job.card, '[data-bar-wrap]').classList.add('hidden');
        setStatus(job, 'Cancelado.');
      }
    });
    refreshChrome();
    await cancelOcr();
  }

  // --- Entrada de archivos ----------------------------------------------------------

  function addFiles(files: File[]): void {
    hideAlert();
    const messages: string[] = [];
    const room = MAX_FILES - jobs.length;
    if (room <= 0) {
      showAlerts([ERRORS.tooManyFiles]);
      return;
    }
    if (files.length > room) messages.push(ERRORS.tooManyFiles);

    let added = 0;
    for (const file of files.slice(0, room)) {
      const isImage = file.type.startsWith('image/') || IMAGE_EXTENSIONS.test(file.name);
      if (!isImage) {
        messages.push(`«${file.name}»: ${ERRORS.notAnImage}`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        messages.push(`«${file.name}»: ${ERRORS.tooLarge}`);
        continue;
      }
      const thumbUrl = URL.createObjectURL(file);
      const card = createCard(file, thumbUrl);
      list.appendChild(card);
      jobs.push({ file, state: 'queued', card, text: '', thumbUrl });
      setStatus(jobs[jobs.length - 1], 'En cola…');
      added++;
    }

    refreshChrome();
    if (added > 0) {
      void processQueue();
      results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    // Los avisos se muestran al final: arrancar la cola no debe borrarlos.
    showAlerts(messages);
  }

  dropzone.addEventListener('click', (event) => {
    if (event.target === dropzone || (event.target as HTMLElement).closest('[data-pick]') === null) fileInput.click();
  });
  pick.addEventListener('click', (event) => {
    event.stopPropagation();
    fileInput.click();
  });
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener('change', () => {
    addFiles(Array.from(fileInput.files ?? []));
    fileInput.value = '';
  });
  ['dragenter', 'dragover'].forEach((type) =>
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add('border-[#0058be]', 'bg-subtle');
    }),
  );
  ['dragleave', 'drop'].forEach((type) =>
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.remove('border-[#0058be]', 'bg-subtle');
    }),
  );
  dropzone.addEventListener('drop', (event) => {
    addFiles(Array.from((event as DragEvent).dataTransfer?.files ?? []));
  });

  // --- Ajustes -----------------------------------------------------------------------

  langButtons.forEach((button) =>
    button.addEventListener('click', () => {
      language = button.dataset.lang as OcrLanguage;
      langButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      refreshChrome();
    }),
  );
  enhanceBox.addEventListener('change', refreshChrome);

  rereadButton.addEventListener('click', () => {
    jobs.forEach((job) => {
      if (job.state === 'done' || job.state === 'failed') {
        job.state = 'queued';
        job.text = '';
        const output = q(job.card, '[data-output]');
        output.classList.add('hidden');
        setStatus(job, 'En cola…', 0);
      }
    });
    refreshChrome();
    void processQueue();
  });

  // --- Acciones por tarjeta (delegadas) y globales --------------------------------

  list.addEventListener('click', async (event) => {
    const target = (event.target as HTMLElement).closest('button');
    if (!target) return;
    const card = target.closest('article') as HTMLElement | null;
    const job = jobs.find((j) => j.card === card);
    if (!job) return;
    const text = q<HTMLTextAreaElement>(job.card, '[data-text]').value; // lo que el usuario haya corregido
    if (target.hasAttribute('data-copy')) {
      const ok = await copyText(text);
      target.textContent = ok ? '¡Copiado!' : 'No se pudo copiar';
      setTimeout(() => (target.textContent = 'Copiar texto'), 1600);
    } else if (target.hasAttribute('data-save')) {
      download(textBlob(text), `${baseName(job.file.name)}.txt`);
    }
  });

  const allText = (): string =>
    jobs
      .filter((j) => j.state === 'done' && j.text.trim())
      .map((j) => `=== ${j.file.name} ===\n${q<HTMLTextAreaElement>(j.card, '[data-text]').value}`)
      .join('\n\n');

  copyAllButton.addEventListener('click', async () => {
    const ok = await copyText(allText());
    copyAllButton.textContent = ok ? '¡Copiado!' : 'No se pudo copiar';
    setTimeout(() => (copyAllButton.textContent = 'Copiar todo'), 1600);
  });
  downloadAllButton.addEventListener('click', () => download(textBlob(allText()), 'texto-extraido.txt'));

  cancelButton.addEventListener('click', () => void abortAll());

  clearButton.addEventListener('click', async () => {
    await abortAll();
    jobs.forEach((job) => URL.revokeObjectURL(job.thumbUrl));
    jobs.length = 0;
    list.replaceChildren();
    hideAlert();
    refreshChrome();
  });
}
