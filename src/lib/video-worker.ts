/// <reference lib="webworker" />
/**
 * Worker de compresión de vídeo. Parte de la tasa de bits real del vídeo y
 * apunta a un ahorro concreto por nivel, bajando resolución y fotogramas
 * cuando la tasa objetivo sería demasiado baja para la resolución original.
 */
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  ConversionCanceledError,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny';

type Level = 'auto' | 'more';

/**
 * `auto`: conserva la resolución (4K y 1440p bajan a 1080p) y pasa de 60 a 30 fps.
 * `more`: hasta 720p, objetivo más agresivo y permite bajar más si hace falta.
 */
const PRESETS: Record<Level, { keep: number; maxFps: number; maxHeight: number; audioKbps: number; allowLower: boolean }> = {
  auto: { keep: 0.6, maxFps: 30, maxHeight: 1080, audioKbps: 128, allowLower: false },
  more: { keep: 0.4, maxFps: 30, maxHeight: 720, audioKbps: 96, allowLower: true },
};

/** Bits por píxel y fotograma mínimos para que H.264 se vea decente. */
const MIN_BPP = 0.04;
const HEIGHT_STEPS = [2160, 1440, 1080, 720, 480, 360];
/** Los codificadores van mucho mejor con medidas múltiplos de 16. */
const mult16 = (n: number) => Math.max(16, Math.round(n / 16) * 16);

let current: Conversion | null = null;
let canceled = false;

async function ensureAac() {
  if (await canEncodeAudio('aac')) return;
  const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
  registerAacEncoder();
}

async function run(file: File, level: Level) {
  if (!(await canEncodeVideo('avc'))) {
    throw { kind: 'error', message: 'Tu navegador no puede generar vídeo H.264. Prueba con Chrome, Edge o Safari actualizado.' };
  }
  await ensureAac();

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let duration: number;
  let vTrack;
  let aTrack;
  try {
    duration = await input.computeDuration();
    vTrack = await input.getPrimaryVideoTrack();
    aTrack = await input.getPrimaryAudioTrack();
  } catch {
    throw { kind: 'error', message: 'No se ha podido leer el vídeo. Puede estar dañado o usar un formato no admitido.' };
  }
  if (!vTrack || !(duration > 0)) throw { kind: 'error', message: 'El archivo no contiene una pista de vídeo válida.' };

  const preset = PRESETS[level];
  const w0 = vTrack.displayWidth;
  const h0 = vTrack.displayHeight;
  const stats = await vTrack.computePacketStats(300).catch(() => null);
  const srcFps = stats && isFinite(stats.averagePacketRate) && stats.averagePacketRate > 0 ? stats.averagePacketRate : 30;
  const fps = Math.min(srcFps, preset.maxFps);

  const totalBps = (file.size * 8) / duration;
  let audioBps = 0;
  if (aTrack) {
    const a = await aTrack.computePacketStats(300).catch(() => null);
    const srcAudio = a && isFinite(a.averageBitrate) ? a.averageBitrate : preset.audioKbps * 1000;
    audioBps = Math.min(srcAudio, preset.audioKbps * 1000);
  }
  const videoBps = Math.max(150_000, totalBps * preset.keep - audioBps);

  // Mayor resolución permitida por el nivel (sin superar la original) que llega a la calidad mínima.
  const capped = Math.min(h0, preset.maxHeight);
  const candidates = preset.allowLower ? [capped, ...HEIGHT_STEPS.filter((x) => x < capped)] : [capped];
  let height = candidates[candidates.length - 1];
  for (const h of candidates) {
    const w = (w0 / h0) * h;
    if (videoBps / (w * h * fps) >= MIN_BPP) {
      height = h;
      break;
    }
  }
  const resize = height < h0;
  const outW = resize ? mult16((w0 / h0) * height) : w0;
  const outH = resize ? mult16(height) : h0;

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const conversion = await Conversion.init({
    input,
    output,
    video: {
      codec: 'avc',
      forceTranscode: true,
      quality: new Quality({ bitrate: Math.round(videoBps) }),
      ...(resize ? { width: outW, height: outH, fit: 'fill' as const } : {}),
      ...(fps < srcFps - 0.5 ? { frameRate: fps } : {}),
    },
    audio: aTrack
      ? { codec: 'aac', forceTranscode: true, quality: new Quality({ bitrate: Math.round(audioBps) }) }
      : { discard: true },
  });
  current = conversion;
  if (canceled) throw new ConversionCanceledError();
  if (!conversion.isValid) throw { kind: 'error', message: 'No se puede convertir este vídeo en tu navegador (códec no admitido).' };

  conversion.onProgress = (p) => self.postMessage({ type: 'progress', value: Math.min(1, Math.max(0, p)) });
  try {
    await conversion.execute();
  } catch (e) {
    if (e instanceof ConversionCanceledError || canceled) throw new ConversionCanceledError();
    throw { kind: 'error', message: 'Ha fallado la compresión. El vídeo puede usar un códec que tu navegador no decodifica.' };
  }
  const buffer = target.buffer;
  if (!buffer) throw { kind: 'error', message: 'No se ha generado el archivo de salida.' };
  return { buffer, duration, width: outW, height: outH, fps: Math.min(fps, srcFps) };
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  if (msg.type === 'cancel') {
    canceled = true;
    void current?.cancel();
    return;
  }
  if (msg.type !== 'start') return;
  try {
    const r = await run(msg.file as File, msg.level as Level);
    (self as unknown as Worker).postMessage({ type: 'done', ...r }, [r.buffer]);
  } catch (err) {
    if (err instanceof ConversionCanceledError) self.postMessage({ type: 'canceled' });
    else self.postMessage({ type: 'error', message: (err as { message?: string })?.message ?? 'Error inesperado al comprimir el vídeo.' });
  }
};
