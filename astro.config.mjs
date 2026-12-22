// @ts-check
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { converters } from './src/data/converters';

// Convertidores con `noindex`: no deben aparecer en el sitemap.
const noindexPaths = new Set(
  converters.filter((c) => !c.priority).map((c) => `/convertidores/${c.slug}`),
);

// https://astro.build/config
export default defineConfig({
  site: 'https://pixelcraft.com',
  // URLs sin barra final, que es lo que sirve Cloudflare Pages.
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [
    sitemap({
      filter: (page) => !noindexPaths.has(new URL(page).pathname.replace(/\/$/, '')),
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
