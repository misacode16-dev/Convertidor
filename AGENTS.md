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

**Validación de entrada:** `ImageTool` pasa `sources` a JS (`data-sources`) y `addFiles` rechaza lo que no coincida, mirando el CONTENIDO (`sniffFormat` en `formats.ts`: firmas de bytes), no la extensión ni el MIME. Antes `sources` solo afectaba al atributo `accept` del diálogo, así que arrastrar un PNG a «GIF a WebP» funcionaba. Un PNG renombrado a `.gif` se rechaza («es PNG»). La home acepta todos los formatos de píxeles (`RASTER_IDS`).

Props principales: `mode` (`convert` o `compress`), `target`, `formats`
(muestra el selector), `sources`, `showQuality`.

**Compresor de imágenes** (`mode=compress`, sin controles: el usuario pidió quitar niveles y deslizador): `encode.ts` usa `optimise` y los ajustes fijos de `COMPRESS`. PNG: paleta adaptativa (prueba 256,128,96,64,48,32 colores y elige la menor con PSNR ≥ 36 dB) con `upng-js` (MIT; descartado libimagequant/pngquant por ser GPL) + oxipng; >30 MP solo oxipng. JPG: mozjpeg (`@jsquash/jpeg`, calidad 75 progresivo). WebP: `@jsquash/webp` calidad 75. AVIF calidad 50. Si el resultado no pesa menos, `worker.ts` devuelve el original. Medido: logo PNG −79 %, PNG con degradado −85 %, foto PNG ruidosa −77 %, JPG −36/−60 %, WebP −68 %.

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

## Convertidores SVG

- **SVG como entrada** (`svg-a-png`, `svg-a-jpg`, `svg-a-webp`, `svg-a-ico`): se rasteriza en el **hilo principal** (`src/lib/svg.ts`), porque los workers no tienen `Image`/DOM. El SVG se carga como `<img>` desde un blob (no ejecuta scripts ni descarga recursos externos). Se fuerza `width/height/viewBox`; si falta todo, 512×512. Luego sigue el flujo normal: el PNG resultante pasa al worker para JPG/WebP. PNG sale directo del canvas. El selector de ancho (512/1024/2048/4096/original) lo pinta `ImageTool` con la prop `svgSize`; por defecto 1024.
- **ICO**: `svgToIco` genera un .ico con 7 tamaños (16–256), cada uno un PNG dentro del contenedor. Solo existe SVG→ICO; no hay otras entradas hacia ICO.
- **Vectorizar** (`png-a-svg`, `jpg-a-svg`): `imagetracerjs` (Unlicense) dentro del worker (`encodeSvg` en `encode.ts`). Prop `vectorize` de `ImageTool` → selector de tipo (`logo` / `detail` / `bw`) → `TRACE_PRESETS`. Imágenes de más de 1600 px de lado se trazan reducidas y el SVG conserva el tamaño original (`width/height` + `viewBox`). **Clave de calidad:** `pathomit` alto (50 en logo) elimina los trazados diminutos del suavizado: logo de 3 colores pasó de 117 trazados/17 KB a 4/2 KB con igual fidelidad. En modo `logo` se calcula antes una paleta de colores dominantes (`dominantPalette` en `encode.ts`, agrupa tonos parecidos) y se pasa a la librería como `pal`: sin ella, el ruido de un JPG generaba 9 azules casi iguales (145 trazados/52 KB) en vez de 2 formas (1,9 KB). Las fotos salen posterizadas y pesadas (se avisa en las páginas, y `image-tool.ts` muestra un aviso si el SVG supera `PHOTO_SVG_BYTES`, 250 KB). Modo `bw`: `toInk` (en `encode.ts`) normaliza el brillo del papel, calcula el umbral con Otsu, amplía las imágenes pequeñas (<1000 px, hasta ×4) y traza solo la tinta sobre fondo transparente (las capas `opacity="0"` se eliminan del SVG). Con un umbral fijo una firma fotografiada salía partida y con fondo blanco; ahora sale completa en 6 KB. Probado con un emoji con degradados y transparencia: modo logo 48 KB, detalle 174 KB, buenos; con una foto de producto: 285 KB posterizado / 3,1 MB ruidoso, malos.
- `FORMATS` ahora incluye `svg` e `ico`; `RASTER_IDS` son los formatos de píxeles y los que admiten por defecto las herramientas genéricas.
- Indexables: svg-a-png, svg-a-jpg, png-a-svg, jpg-a-svg. Secundarios (`noindex`): svg-a-webp, svg-a-ico. Sin conversiones a/desde PDF a propósito (petición del usuario).

## Generador de códigos QR (`/generador-codigo-qr`)

- `src/lib/qr.ts`: payloads por tipo (enlace, texto, WiFi, WhatsApp, vCard, correo, tel/SMS; escapes según cada formato), matriz con `uqr` (solo calcula la matriz) y **un único dibujo SVG** (`renderSvg`): vista previa, descarga SVG y PNG (`svgToPngBlob` dibuja ese SVG en un canvas) salen idénticos. UI: `QrTool.astro` + `qr-tool.ts` (se regenera al escribir, con 120 ms de retardo).
- Clave de robustez: los patrones de **sincronización (tipo 3) y alineación (tipo 4) se dibujan siempre cuadrados**, aunque el estilo sea redondeado o de puntos. Con ellos redondos, un lector estricto (jsQR) fallaba en 4 de cada 5 códigos; cuadrados, 5/5 en todos los estilos, con y sin logo.
- Con logo: nivel de corrección H, versión mínima 5 y se omiten los módulos bajo el logo (22 % del lado). El logo se reduce a 256 px antes de incrustarlo.
- Avisos de contraste bajo / código invertido (`checkContrast`) y de fondo transparente. Si el texto no cabe, `buildMatrix` baja el nivel de corrección antes de rendirse.
- Solo QR estáticos (los dinámicos necesitan servidor). Verificado leyendo de vuelta con jsQR (solo en pruebas, no está en el proyecto; este navegador no trae `BarcodeDetector`).

## OCR imagen a texto (`/imagen-a-texto`)

- `tesseract.js` 7 (Apache-2.0). **Motor y datos se sirven desde nuestro dominio** (`public/ocr/`), nunca desde un CDN: `scripts/copy-ocr-assets.mjs` los copia desde `node_modules` y se ejecuta antes de `pnpm dev` y `pnpm build` (`public/ocr/` está en `.gitignore`). Si despliegas subiendo `dist/` a mano, haz `pnpm build` antes. Contenido: `worker.min.js`, las 3 variantes `*-lstm.wasm.js` del core (el trabajador elige una y solo descarga esa), y `spa`/`eng` `best_int` (.gz).
- Descarga la primera vez que se lee: ~6 MB (motor 3,9 + español 2,1; con inglés ~9 MB). tesseract.js cachea los idiomas en IndexedDB (`keyval-store`); `_headers` pone 7 días de caché a `/ocr/*`.
- `src/lib/ocr.ts`: `prepareImage` (orientación EXIF, fondo blanco, amplía imágenes pequeñas hasta lado 1600 ×3 máx., reduce >3500 px, «mejorar contraste» opcional con auto-niveles) y `recognize` (OEM 1 = solo LSTM; un trabajador reutilizado mientras no cambie el idioma). `cancelOcr` destruye el trabajador. `ocr-tool.ts`: cola secuencial con **contador de generación**: un trabajador destruido puede no responder nunca, y así la cola nueva no se bloquea.
- Medido en el entorno de pruebas: línea suelta ~2 s incluyendo carga; página A4 a 300 ppp (897 palabras, 69 líneas) ~12 s, 69/69 líneas, 93 % de confianza, algún fallo suelto («ü» → «ii»). Manuscrito: no fiable (se avisa). Comprobado que el trabajador solo pide `/ocr/...` de nuestro origen (envolviendo `Worker` para registrar fetch/importScripts).
- No hay PDF a propósito (petición del usuario).

## Sin conexión = sin herramientas (decisión del usuario)

Las herramientas **no deben funcionar sin internet** (y las políticas no pueden decir lo contrario). `Layout.astro` lleva un script que pone `inert` + aspecto desactivado a `[data-image-tool], [data-ocr-tool], [data-qr-tool], [data-video-tool]` cuando no hay conexión (sin aviso visible: el usuario pidió quitarlo). Se detecta con los eventos `online/offline` y, porque `navigator.onLine` da `true` con wifi sin internet, con un `HEAD /favicon.svg` a nuestro propio dominio cada 20 s (solo con la pestaña visible) y al volver a la pestaña. Si añades una herramienta nueva, añade su atributo raíz a `TOOLS`. No hay service worker a propósito (haría la web utilizable offline). Límite conocido: el aviso no impide que un trabajo ya iniciado termine, ni que un usuario avanzado lo salte desde las herramientas de desarrollo.
