/**
 * SVG → PNG/ICO en el hilo principal. Los workers no tienen DOM ni `Image`,
 * y rasterizar un SVG necesita que el navegador lo dibuje.
 *
 * Seguridad: el SVG se carga siempre como `<img>`, donde el navegador no
 * ejecuta scripts ni descarga recursos externos.
 */
import { ERRORS, MAX_PIXELS } from './limits';

export type SvgWidth = 'original' | number;

interface ParsedSvg {
  root: SVGSVGElement;
  width: number;
  height: number;
}

const DEFAULT_SIZE = 512;

function parseLength(value: string | null): number {
  const match = /^\s*([\d.]+)\s*(px)?\s*$/i.exec(value ?? '');
  return match ? parseFloat(match[1]) : NaN;
}

function parseSvg(text: string): ParsedSvg {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement as unknown as SVGSVGElement;
  if (!root || root.localName !== 'svg' || doc.querySelector('parsererror')) {
    throw new Error(ERRORS.svgInvalid);
  }

  const vb = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const hasViewBox = !!vb && vb.length === 4 && vb[2] > 0 && vb[3] > 0 && vb.every(Number.isFinite);

  let width = parseLength(root.getAttribute('width'));
  let height = parseLength(root.getAttribute('height'));

  if (hasViewBox) {
    const ratio = vb![3] / vb![2];
    if (width > 0 && !(height > 0)) height = width * ratio;
    else if (height > 0 && !(width > 0)) width = height / ratio;
    else if (!(width > 0) && !(height > 0)) {
      width = vb![2];
      height = vb![3];
    }
  } else if (!(width > 0) || !(height > 0)) {
    width = DEFAULT_SIZE;
    height = DEFAULT_SIZE;
  }

  if (!hasViewBox) root.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return { root, width, height };
}

async function drawSvg(
  root: SVGSVGElement,
  naturalW: number,
  naturalH: number,
  canvasW: number,
  canvasH: number,
): Promise<HTMLCanvasElement> {
  if (canvasW * canvasH > MAX_PIXELS) throw new Error(ERRORS.tooManyPixels);

  // Escala para que el SVG quepa entero en el lienzo conservando la proporción.
  const scale = Math.min(canvasW / naturalW, canvasH / naturalH);
  const drawW = Math.max(1, Math.round(naturalW * scale));
  const drawH = Math.max(1, Math.round(naturalH * scale));

  const clone = root.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', String(drawW));
  clone.setAttribute('height', String(drawH));
  if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const xml = new XMLSerializer().serializeToString(clone);

  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new Error(ERRORS.svgRender);
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(ERRORS.svgRender);
    ctx.drawImage(img, Math.round((canvasW - drawW) / 2), Math.round((canvasH - drawH) / 2), drawW, drawH);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(ERRORS.encodeFailed))), 'image/png'),
  );
}

/** Rasteriza un SVG a PNG con transparencia, al ancho pedido (o su tamaño propio). */
export async function svgToPng(file: Blob, width: SvgWidth): Promise<Blob> {
  const { root, width: w, height: h } = parseSvg(await file.text());
  const outW = width === 'original' ? Math.max(1, Math.round(w)) : width;
  const outH = Math.max(1, Math.round((outW * h) / w));
  return canvasToPng(await drawSvg(root, w, h, outW, outH));
}

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

/** Icono .ico con varios tamaños, cada uno como PNG dentro del contenedor. */
export async function svgToIco(file: Blob): Promise<Blob> {
  const { root, width: w, height: h } = parseSvg(await file.text());

  const images: { size: number; data: Uint8Array }[] = [];
  for (const size of ICO_SIZES) {
    const png = await canvasToPng(await drawSvg(root, w, h, size, size));
    images.push({ size, data: new Uint8Array(await png.arrayBuffer()) });
  }

  const headerSize = 6 + 16 * images.length;
  const total = headerSize + images.reduce((sum, i) => sum + i.data.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);

  view.setUint16(2, 1, true); // tipo: icono
  view.setUint16(4, images.length, true);

  let offset = headerSize;
  images.forEach((image, index) => {
    const entry = 6 + index * 16;
    out[entry] = image.size >= 256 ? 0 : image.size; // 0 significa 256
    out[entry + 1] = image.size >= 256 ? 0 : image.size;
    view.setUint16(entry + 4, 1, true); // planos
    view.setUint16(entry + 6, 32, true); // bits por píxel
    view.setUint32(entry + 8, image.data.length, true);
    view.setUint32(entry + 12, offset, true);
    out.set(image.data, offset);
    offset += image.data.length;
  });

  return new Blob([out], { type: 'image/x-icon' });
}
