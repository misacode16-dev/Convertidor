# PixelCraft

Herramientas de conversión y compresión de imágenes. Sitio estático en Astro 7 +
Tailwind 4, pensado para Cloudflare Pages.

**Todo el procesamiento ocurre en el navegador.** No hay backend y no debe haberlo:
es el argumento de venta del producto y la base de la política de privacidad. Si
alguna vez una herramienta necesitase subir un archivo a un servidor, habría que
cambiar antes `src/pages/privacidad.astro` y `src/pages/cookies.astro`.

## Development

Servidor de desarrollo en segundo plano:

```
astro dev --background
```

Se gestiona con `astro dev stop`, `astro dev status` y `astro dev logs`.

## Arquitectura

### Marca y dominio

`src/config/site.ts` es el único sitio donde viven el nombre, el dominio y el
correo de contacto. El dominio también aparece en `astro.config.mjs` (`site`,
que el sitemap necesita) y en `public/robots.txt`.

### Núcleo de conversión — `src/lib/`

| Archivo | Responsabilidad |
| --- | --- |
| `limits.ts` | Límites del producto: 10 archivos, 50 MB, 100 MP, y los mensajes de error |
| `formats.ts` | Registro de formatos: MIME, extensión, transparencia, qué sabe hacer el navegador |
| `decode.ts` | Archivo → `ImageData`. Corre en el worker |
| `encode.ts` | `ImageData` → `Blob`. Corre en el worker |
| `worker.ts` | El Web Worker. Un archivo de 50 MB bloquearía el hilo principal |
| `convert-client.ts` | Cliente del worker en el hilo principal, con reparto por id |
| `zip.ts` | Empaquetado con `fflate`, nivel 0 y nombres desduplicados |
| `image-tool.ts` | Controlador de UI compartido por las tres pantallas |

Los codificadores WebAssembly (`@jsquash/avif`, `@jsquash/oxipng`, `utif2`,
`gifenc`) se cargan con `await import()` **dentro del worker**: solo se descargan
cuando el usuario pide ese formato. No los muevas a imports estáticos.

Están en `optimizeDeps.exclude` de `astro.config.mjs` porque esbuild rompe la
resolución del `.wasm` al pre-empaquetarlos.

jSquash usa la variante multihilo solo si hay `SharedArrayBuffer`, que requiere
aislamiento de origen cruzado. Como no servimos cabeceras COOP/COEP (romperían
los anuncios), siempre cae en la versión de un hilo. Es correcto y deliberado.

### Interfaz

`src/components/ImageTool.astro` es la herramienta completa. Toda su
configuración viaja en atributos `data-`, que `image-tool.ts` lee, así que el
mismo script sirve para la home, los 26 convertidores y el compresor.

Props principales: `mode` (`convert` o `compress`), `target`, `formats`
(muestra el selector), `sources`, `showQuality`, `showLevels`.

### Contenido y SEO — `src/data/converters.ts`

Fuente única de verdad de los 26 convertidores. La consumen `Home/Tools.astro`,
`pages/convertidores/index.astro`, la ruta dinámica `[conversion].astro` y el
filtro del sitemap en `astro.config.mjs` (`@astrojs/sitemap`).

**Añadir un convertidor nuevo:** una entrada en el array. La página, el enlace
desde la home y el del hub salen solos.

**El campo `priority` decide la indexación.** Las 8 páginas con `priority: true`
llevan contenido propio y son indexables; las 18 con `priority: false` funcionan
igual pero salen con `noindex, follow` y fuera del sitemap, porque 26 páginas
calcadas serían *doorway pages* y competirían entre ellas.

**Para promocionar una página secundaria:** escríbele `body`, `table` y `faq`
propios (de 400 a 600 palabras, sin repetir lo que ya dice otra página) y cambia
`priority` a `true`. Entrará en el sitemap automáticamente.

### Publicidad

`src/components/AdSlot.astro` reserva la altura del anuncio pero no renderiza
nada. Cuando llegue el identificador de AdSense: el script va en `Head.astro` y
la unidad `<ins class="adsbygoogle">` en ese componente. Mantén la altura
reservada o se disparará el CLS.

## Documentation

Documentación completa: https://docs.astro.build

- [Páginas, rutas dinámicas y middleware](https://docs.astro.build/en/guides/routing/)
- [Componentes Astro](https://docs.astro.build/en/basics/astro-components/)
- [Estilos y Tailwind](https://docs.astro.build/en/guides/styling/)

## Compresión de vídeo (`/convertidores/comprimir-video`)

- Motor: `src/lib/video-worker.ts` (Web Worker, WebCodecs + Mediabunny, MPL-2.0); `video-compress.ts` es el cliente que lo lanza. Entrada MP4/MOV/WebM/MKV, salida siempre MP4 (H.264 + AAC). Streaming; el resultado se acumula en un `BufferTarget`.
- Modos (`PRESETS` en el worker): `auto` (por defecto) conserva la resolución (>1080p baja a 1080p), 30 fps máx., conserva ~60 % del peso y **no** baja resolución por bits/píxel; si ahorra <10 % devuelve el original. `more` (casilla «Reducir más»): hasta 720p, conserva ~40 % y puede bajar más si los bits por píxel quedan bajo `MIN_BPP`. Medidas en múltiplos de 16.
- **Por qué hay tope de resolución:** el codificador tiene un suelo de tasa de bits (~2 Mbps a 1080p): pidiendo menos no baja. En vídeos ya comprimidos solo bajar resolución/fps ahorra de verdad. Medido con el esquema anterior de 3 niveles (ya retirado) sobre un 1080p60 sintético: −36 % / −50 % / −73 %.
- Si el resultado pesa ≥ original, se devuelve el original (`unchanged`).
- AAC: se usa el del navegador; si falta, `@mediabunny/aac-encoder` se carga bajo demanda (~1,1 MB).
- Rendimiento: sin codificador por hardware (como en el entorno de pruebas) bajar de resolución es lento (~3,5× tiempo real en 480p); no verificado en hardware real. La UI muestra tiempo restante y avisa de que Chrome puede marcar la pestaña como «consume recursos».
- UI: `VideoTool.astro` + `src/lib/video-tool.ts`, controlador propio (1 archivo cada vez, progreso, cancelar). No comparte código con `image-tool.ts` a propósito.
- Límite: `MAX_VIDEO_BYTES` (200 MB) en `limits.ts`. Sin WebCodecs (p. ej. Firefox Android) se muestra aviso y se desactiva la zona de carga.
- Pendiente de decidir: descargadores de vídeo (YouTube/TikTok/Facebook/Instagram). Requieren servidor con yt-dlp; no encajan en Cloudflare Pages y tienen riesgo con AdSense.
