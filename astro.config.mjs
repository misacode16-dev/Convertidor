// @ts-check
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { statSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import { converters } from './src/data/converters';

// Convertidores con `noindex`: no deben aparecer en el sitemap.
const noindexPaths = new Set(
  converters.filter((c) => !c.priority).map((c) => `/convertidores/${c.slug}`),
);

// `lastmod` del sitemap: fecha de modificación del archivo que genera cada página.
// Los convertidores comparten plantilla y datos, así que usan la más reciente de ambos.
const mtime = (file) => statSync(new URL(file, import.meta.url)).mtime;
const newest = (...files) => new Date(Math.max(...files.map((f) => mtime(f).getTime())));
const SOURCES = {
  '/': ['./src/pages/index.astro', './src/Home/Tools.astro'],
  '/convertidores': ['./src/pages/convertidores/index.astro', './src/data/converters.ts'],
  '/convertidores/comprimir-imagenes': ['./src/pages/convertidores/comprimir-imagenes.astro'],
  '/convertidores/comprimir-video': ['./src/pages/convertidores/comprimir-video.astro'],
  '/generador-codigo-qr': ['./src/pages/generador-codigo-qr.astro'],
  '/imagen-a-texto': ['./src/pages/imagen-a-texto.astro'],
  '/privacidad': ['./src/pages/privacidad.astro'],
  '/terminos': ['./src/pages/terminos.astro'],
  '/cookies': ['./src/pages/cookies.astro'],
};
const CONVERTER_SOURCES = ['./src/pages/convertidores/[conversion].astro', './src/data/converters.ts'];

// https://astro.build/config
export default defineConfig({
  site: 'https://pixelcraft27.com',
  // URLs sin barra final, que es lo que sirve Cloudflare Pages.
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [
    sitemap({
      filter: (page) => !noindexPaths.has(new URL(page).pathname.replace(/\/$/, '')),
      serialize(item) {
        const path = new URL(item.url).pathname.replace(/\/$/, '') || '/';
        const files = SOURCES[path] ?? (path.startsWith('/convertidores/') ? CONVERTER_SOURCES : null);
        if (files) item.lastmod = newest(...files).toISOString();
        return item;
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    worker: { format: 'es' },
    // Los paquetes de jSquash traen WebAssembly: si esbuild los pre-empaqueta,
    // rompe la resolución del .wasm.
    optimizeDeps: {
      exclude: ['@jsquash/avif', '@jsquash/oxipng', '@jsquash/jpeg', '@jsquash/webp'],
    },
  },
});
