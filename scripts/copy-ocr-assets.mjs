// Copia el motor de OCR y los idiomas a public/ocr/ para servirlos desde nuestro
// propio dominio. Así la imagen del usuario no necesita ningún CDN externo y la
// promesa «no sale de tu dispositivo» se puede comprobar en la pestaña de red.
//
// Se ejecuta antes de `astro dev` y `astro build`. public/ocr/ no se versiona.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'ocr');
const require = createRequire(join(root, 'package.json'));

/** Carpeta de un paquete, resolviéndolo desde otro (pnpm anida las dependencias). */
function packageDir(name, from = join(root, 'package.json')) {
  const resolver = createRequire(from);
  return dirname(resolver.resolve(`${name}/package.json`));
}

const tesseract = packageDir('tesseract.js');
const core = packageDir('tesseract.js-core', join(tesseract, 'package.json'));
const languages = ['spa', 'eng'];

// Solo las variantes LSTM (el modo que usamos). El trabajador elige la mejor
// según lo que admita el dispositivo, y el navegador solo descarga una.
const files = [
  [join(tesseract, 'dist', 'worker.min.js'), 'worker.min.js'],
  [join(core, 'tesseract-core-lstm.wasm.js'), 'core/tesseract-core-lstm.wasm.js'],
  [join(core, 'tesseract-core-simd-lstm.wasm.js'), 'core/tesseract-core-simd-lstm.wasm.js'],
  [join(core, 'tesseract-core-relaxedsimd-lstm.wasm.js'), 'core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ...languages.map((lang) => [
    join(packageDir(`@tesseract.js-data/${lang}`), '4.0.0_best_int', `${lang}.traineddata.gz`),
    `lang/${lang}.traineddata.gz`,
  ]),
];

mkdirSync(join(out, 'core'), { recursive: true });
mkdirSync(join(out, 'lang'), { recursive: true });

let copied = 0;
for (const [from, to] of files) {
  if (!existsSync(from)) throw new Error(`Falta ${from}. ¿Has ejecutado pnpm install?`);
  const target = join(out, to);
  // Se evita copiar de nuevo lo que ya está igual (acelera `astro dev`).
  if (existsSync(target) && statSync(target).size === statSync(from).size) continue;
  copyFileSync(from, target);
  copied++;
}

const version = JSON.parse(readFileSync(join(tesseract, 'package.json'), 'utf8')).version;
console.log(`[ocr] tesseract.js ${version}: ${copied} archivo(s) copiados a public/ocr (${files.length} en total)`);
