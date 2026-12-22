import {
  MIN_VERSION_WITH_LOGO,
  QrTooLongError,
  buildMatrix,
  buildPayload,
  checkContrast,
  renderSvg,
  svgToPngBlob,
  type QrEcc,
  type QrFields,
  type QrStyle,
  type QrType,
} from './qr';

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
/** El logo se reduce antes de incrustarlo para que el SVG no pese megas. */
const LOGO_MAX_SIDE = 256;

/** Descarga un blob con un nombre de archivo. */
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

/** Lee el logo y lo reduce a un PNG en data URL. */
async function prepareLogo(file: File): Promise<string> {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const width = image.naturalWidth || LOGO_MAX_SIDE;
    const height = image.naturalHeight || LOGO_MAX_SIDE;
    const k = Math.min(1, LOGO_MAX_SIDE / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * k));
    canvas.height = Math.max(1, Math.round(height * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo leer el logo.');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function initQrTool(): void {
  const root = document.querySelector<HTMLElement>('[data-qr-tool]');
  if (!root) return;

  const preview = root.querySelector<HTMLImageElement>('[data-preview]')!;
  const empty = root.querySelector<HTMLElement>('[data-empty]')!;
  const note = root.querySelector<HTMLElement>('[data-note]')!;
  const pngButton = root.querySelector<HTMLButtonElement>('[data-download="png"]')!;
  const svgButton = root.querySelector<HTMLButtonElement>('[data-download="svg"]')!;
  const logoInput = root.querySelector<HTMLInputElement>('[data-logo-input]')!;
  const logoPick = root.querySelector<HTMLButtonElement>('[data-logo-pick]')!;
  const logoRemove = root.querySelector<HTMLButtonElement>('[data-logo-remove]')!;
  const logoLabel = root.querySelector<HTMLElement>('[data-logo-label]')!;
  const transparentBox = root.querySelector<HTMLInputElement>('[data-transparent]')!;
  const backgroundInput = root.querySelector<HTMLInputElement>('[data-color="background"]')!;
  const foregroundInput = root.querySelector<HTMLInputElement>('[data-color="foreground"]')!;
  const wifiPassword = root.querySelector<HTMLElement>('[data-wifi-password]')!;
  const smsBody = root.querySelector<HTMLElement>('[data-sms-body]')!;

  let type: QrType = 'link';
  let style: QrStyle = 'square';
  let pixels = 1024;
  let telMode: 'tel' | 'sms' = 'tel';
  let logo: string | null = null;
  let svg = '';
  let previewUrl: string | null = null;
  let timer: number | undefined;

  const press = (buttons: NodeListOf<HTMLElement>, active: (button: HTMLElement) => boolean) =>
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(active(button))));

  function readFields(): QrFields {
    const fields: Record<string, string | boolean> = {};
    root!.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-field]').forEach((el) => {
      const name = el.dataset.field!;
      fields[name] = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value;
    });
    return { ...fields, telMode } as QrFields;
  }

  function showNote(message: string | null): void {
    note.textContent = message ?? '';
    note.classList.toggle('hidden', !message);
  }

  function setOutput(enabled: boolean): void {
    pngButton.disabled = !enabled;
    svgButton.disabled = !enabled;
  }

  function clearPreview(): void {
    svg = '';
    preview.classList.add('hidden');
    empty.classList.remove('hidden');
    setOutput(false);
  }

  function render(): void {
    const payload = buildPayload(type, readFields());
    if (!payload) {
      clearPreview();
      showNote(null);
      return;
    }

    const wanted: QrEcc = logo ? 'H' : 'M';
    let matrix;
    try {
      matrix = buildMatrix(payload, wanted, logo ? MIN_VERSION_WITH_LOGO : 1);
    } catch (error) {
      clearPreview();
      showNote(error instanceof QrTooLongError ? error.message + ' Acórtalo e inténtalo de nuevo.' : 'No se pudo generar el código.');
      return;
    }

    const transparent = transparentBox.checked;
    svg = renderSvg(matrix, {
      foreground: foregroundInput.value,
      background: backgroundInput.value,
      transparent,
      style,
      pixels,
      logo,
    });

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    preview.src = previewUrl;
    preview.classList.remove('hidden');
    empty.classList.add('hidden');
    setOutput(true);

    // Avisos que el usuario necesita para que su QR se pueda leer.
    const contrast = checkContrast(foregroundInput.value, backgroundInput.value, transparent);
    if (contrast === 'low') showNote('Hay poco contraste entre el código y el fondo: muchos móviles no lo leerán. Usa un color de código bastante más oscuro que el fondo.');
    else if (contrast === 'inverted') showNote('El código es más claro que el fondo. Muchos lectores de QR no entienden los códigos invertidos: usa un código oscuro sobre fondo claro.');
    else if (matrix.ecc !== wanted) showNote('El contenido es muy largo: hemos reducido la corrección de errores para que quepa. Si añades logo, comprueba que se lee.');
    else if (transparent) showNote('Con fondo transparente, ponlo siempre sobre un color claro: si lo pones sobre uno oscuro no se podrá leer.');
    else showNote(null);
  }

  function schedule(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(render, 120);
  }

  // Tipo de contenido.
  const typeButtons = root.querySelectorAll<HTMLElement>('[data-qr-type]');
  const panels = root.querySelectorAll<HTMLElement>('[data-panel]');
  typeButtons.forEach((button) =>
    button.addEventListener('click', () => {
      type = button.dataset.qrType as QrType;
      // «Enlace» y «Texto» son botones distintos; el resto coincide con su panel.
      press(typeButtons, (b) => b === button);
      panels.forEach((panel) => panel.classList.toggle('hidden', panel.dataset.panel !== type));
      render();
    }),
  );

  // Forma y tamaño.
  const styleButtons = root.querySelectorAll<HTMLElement>('[data-qr-style]');
  styleButtons.forEach((button) =>
    button.addEventListener('click', () => {
      style = button.dataset.qrStyle as QrStyle;
      press(styleButtons, (b) => b === button);
      render();
    }),
  );
  const sizeButtons = root.querySelectorAll<HTMLElement>('[data-qr-size]');
  sizeButtons.forEach((button) =>
    button.addEventListener('click', () => {
      pixels = Number(button.dataset.qrSize);
      press(sizeButtons, (b) => b === button);
      render();
    }),
  );

  // Teléfono / SMS.
  const telButtons = root.querySelectorAll<HTMLElement>('[data-tel-mode]');
  telButtons.forEach((button) =>
    button.addEventListener('click', () => {
      telMode = button.dataset.telMode as 'tel' | 'sms';
      press(telButtons, (b) => b === button);
      smsBody.classList.toggle('hidden', telMode !== 'sms');
      render();
    }),
  );

  // WiFi sin contraseña: se oculta el campo.
  root.querySelector<HTMLSelectElement>('[data-field="security"]')!.addEventListener('change', (event) => {
    wifiPassword.classList.toggle('hidden', (event.target as HTMLSelectElement).value === 'nopass');
  });

  // Fondo transparente: el selector de fondo deja de tener efecto.
  transparentBox.addEventListener('change', () => {
    backgroundInput.disabled = transparentBox.checked;
    backgroundInput.classList.toggle('opacity-40', transparentBox.checked);
  });

  // Cualquier cambio en un campo, color o casilla.
  root.addEventListener('input', schedule);
  root.addEventListener('change', schedule);

  // Logo.
  logoPick.addEventListener('click', () => logoInput.click());
  logoInput.addEventListener('change', async () => {
    const file = logoInput.files?.[0];
    logoInput.value = '';
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) {
      showNote('El logo pesa más de 5 MB. Prueba con una imagen más pequeña.');
      return;
    }
    try {
      logo = await prepareLogo(file);
      logoLabel.textContent = 'Cambiar logo';
      logoRemove.classList.remove('hidden');
      render();
    } catch {
      showNote('No se pudo leer ese logo. Prueba con un PNG o un JPG.');
    }
  });
  logoRemove.addEventListener('click', () => {
    logo = null;
    logoLabel.textContent = 'Añadir logo';
    logoRemove.classList.add('hidden');
    render();
  });

  // Descargas.
  const fileName = (extension: string) => `codigo-qr-${type === 'phone' ? telMode : type}.${extension}`;
  svgButton.addEventListener('click', () => {
    if (svg) download(new Blob([svg], { type: 'image/svg+xml' }), fileName('svg'));
  });
  pngButton.addEventListener('click', async () => {
    if (!svg) return;
    try {
      download(await svgToPngBlob(svg, pixels), fileName('png'));
    } catch {
      showNote('No se pudo crear el PNG. Prueba a descargar el SVG.');
    }
  });

  render();
}
