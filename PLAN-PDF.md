# Plan: herramientas PDF de PixelCraft

## Contexto

Se añaden 13 herramientas PDF con las mismas reglas que las de imagen: hasta **10 archivos**, **50 MB por archivo**, sin registro, sin límite de usos, **todo en el navegador** (ningún archivo se sube).

| Grupo | Herramientas |
|---|---|
| Comprimir | Comprimir PDF |
| PDF → otro | Word, PowerPoint, Excel, JPG, PNG, HTML |
| Otro → PDF | Word, PowerPoint, Excel, JPG, PNG, HTML |

"Opciones para elegir" se resuelve igual que con las imágenes: una herramienta con selector en el hub `/pdf`, más una página propia por conversión (`/pdf/pdf-a-word`…) para posicionar en Google. Mismo núcleo, dos puertas de entrada.

## Qué dice la investigación (y qué cambia)

1. **PDF → Word/Excel/PPT no se puede hacer "perfecto" en el navegador ni en ningún sitio.** Un PDF guarda posiciones de glifos, no párrafos ni tablas; reconstruirlos es heurística. Lo hacemos bien para PDFs con texto (informes, contratos, facturas) y avisamos con claridad en escaneos (decisión tuya: sin OCR). Prometer "idéntico al original" sería falso y los competidores que lo prometen reciben quejas.
2. **Word/Excel/PPT → PDF solo es fiable con LibreOffice.** Existe en WebAssembly (ZetaOffice, MPL-2.0, wrapper `zetajs` MIT) y hay repos que ya lo usan en navegador, p. ej. [Rhgx/libre-convert](https://github.com/Rhgx/libre-convert) (MIT) y [Conscious-AI/doc-to-pdf-lowa](https://github.com/Conscious-AI/doc-to-pdf-lowa). Es la opción **más simple y gratuita**: el motor (~36 MB de wasm + datos) se sirve desde `cdn.zetaoffice.net`, sin alojarlo nosotros.
3. **Ghostscript queda descartado**: es AGPL y con anuncios te obligaría a publicar tu código o pagar licencia. La alternativa permisiva más seria es **`gemapdf`** (Rust → WASM, Apache-2.0/MIT, 0,7 MB gzip, comprime las imágenes internas conservando texto). Es un proyecto joven (creado en sept. 2026, 2 estrellas), así que **no lo adoptamos a ciegas**: primero una prueba con PDFs reales (ver Fase 0) y, si falla, plan B con pdf.js + pdf-lib.

## Conflictos que hay que resolver (descubiertos al investigar)

- **Cloudflare Pages limita cada archivo a 25 MiB.** Por eso el motor de LibreOffice no puede ir en tu repo: se carga de la CDN de ZetaOffice. Coste: dependencia de un tercero y su CDN verá la IP del visitante (no sus archivos). Hay que **declararlo en Privacidad**.
- **LibreOffice WASM exige aislamiento de origen cruzado (COOP/COEP)**, que rompe los anuncios de terceros. Solución: poner esas cabeceras **solo en las 3 páginas Word/Excel/PPT → PDF** (vía `_headers`) y no colocar anuncios en ellas. El resto del sitio queda igual. Hay que confirmar en la prueba que la CDN envía las cabeceras CORP/CORS necesarias.
- **Fuentes**: LibreOffice WASM trae un juego limitado de tipografías; un Word con Calibri o fuentes propias puede salir con sustitutas. Se avisa en la página y se mide en la prueba.
- **Primera descarga de ~40 MB** en Office→PDF: barra de progreso real y mensaje claro; después queda en caché del navegador.

## Arquitectura

**Refactor previo, sin tocar el comportamiento.** `src/lib/image-tool.ts` mezcla lo genérico (dropzone, cola, límites, avisos, scroll, .zip) con lo propio de imágenes (detectar formato, miniaturas). Se separa:

- `src/lib/file-tool.ts` — controlador genérico. Cada herramienta aporta un *motor* `run(file, opciones) → { outputs: {name, blob}[] }`. Un archivo puede generar **varios** resultados (un PDF de 12 páginas → 12 imágenes), que se descargan como .zip por archivo.
- `ImageTool.astro` sigue funcionando igual; nuevo `PdfTool.astro` con las props que hagan falta (modo, formato de salida, opciones).
- Se mantiene `MAX_FILES = 10` y `MAX_FILE_BYTES = 50 MB`; se añade `MAX_PDF_PAGES` (propuesta: 300 por archivo, para no agotar memoria).

**Motores** (`src/lib/pdf/`, cada uno en Web Worker y con import dinámico para no pesar en la carga inicial):

| Herramienta | Motor | Licencia | Notas |
|---|---|---|---|
| PDF → JPG / PNG | `pdfjs-dist` renderiza cada página a canvas | Apache-2.0 | Escala ajustable (calidad); reutiliza el codificador de imagen existente |
| JPG / PNG → PDF | `pdf-lib` | MIT | JPG se incrusta **sin recomprimir**; opción de "unir todo en un PDF" o uno por imagen; tamaño de página = imagen o A4 |
| PDF → Word | `pdfjs-dist` (texto + imágenes) → `docx` | Apache-2.0 / MIT | Líneas por posición Y, párrafos por separación, títulos por tamaño de fuente, listas, imágenes. Tablas simples |
| PDF → Excel | `pdfjs-dist` → detección de columnas → `exceljs` | Apache-2.0 / MIT | Una hoja por tabla detectada. Solo tablas con alineación clara. No usamos `xlsx` (SheetJS) de npm: está abandonado y con vulnerabilidades |
| PDF → PowerPoint | `pdfjs-dist` → `pptxgenjs` | Apache-2.0 / MIT | Opción **Editable** (cuadros de texto + fotos) o **Fiel** (cada página como imagen) |
| PDF → HTML | `pdfjs-dist` | Apache-2.0 | Un único .html con imágenes incrustadas, texto en flujo |
| Word / Excel / PPT → PDF | ZetaOffice (LibreOffice WASM) vía `zetajs` | MPL-2.0 / MIT | Admite también .doc/.xls/.ppt/.odt. Gráficos de Excel pueden no salir (limitación conocida de esa build) |
| HTML → PDF | iframe aislado (`sandbox` sin scripts) + `html2canvas` + `pdf-lib` | MIT | PDF de páginas-imagen: texto no seleccionable, y solo se ve lo que el .html lleva dentro (sin recursos externos). Se avisa |
| Comprimir PDF | `gemapdf` WASM (o plan B pdf.js + pdf-lib) | Apache-2.0/MIT | Niveles Ligera / Equilibrada / Máxima; mismo criterio que imágenes: nunca devolver un archivo mayor, mostrar el ahorro real |

**Casos límite que se cubren desde el principio:** PDF con contraseña (mensaje claro, sin colgarse), PDF corrupto, PDF escaneado sin texto (aviso "este PDF es una imagen: usa PDF a JPG"), archivo que no es del tipo esperado (se valida la firma real, no solo la extensión), un archivo que falla no detiene la cola.

## Datos, SEO y legal

- `src/data/pdf-tools.ts`: igual que `converters.ts`, con campo `priority`. **Indexables con contenido propio (8):** comprimir-pdf, pdf-a-word, word-a-pdf, pdf-a-jpg, jpg-a-pdf, pdf-a-excel, excel-a-pdf, powerpoint-a-pdf. Las otras 5 funcionan con `noindex` hasta ganar autoridad.
- Contenido escrito una por una (400-600 palabras, tabla, 4-5 FAQ distintas), con las advertencias honestas: PDF→Word no es idéntico, los escaneos necesitan OCR, qué se pierde al comprimir.
- Ángulo diferencial: *"sin subir tu PDF"* — muy relevante en PDFs porque son contratos, facturas y DNIs. Smallpdf limita a 2 documentos al día en gratis y la mayoría sube el archivo.
- Hub `/pdf`, enlace en navbar y footer, sección en la home, filtro del sitemap actualizado.
- **Privacidad y Cookies**: declarar la CDN de ZetaOffice; el resto sigue siendo "los archivos no salen del dispositivo".
- `AGENTS.md`: documentar el motor genérico y cómo añadir una herramienta.

## Orden de trabajo (cada fase se puede publicar sola)

0. **Prueba de viabilidad (antes de escribir producto):** `gemapdf` contra 5 PDFs reales; ZetaOffice contra un docx, un xlsx y un pptx de prueba en una página con COOP/COEP, comprobando CDN, fuentes y gráficos. Si algo falla, te lo digo con el dato y cambiamos al plan B antes de invertir más.
1. Refactor a `file-tool` + regresión de las herramientas de imagen.
2. JPG/PNG → PDF y PDF → JPG/PNG (lo más sólido, valida el motor multi-salida).
3. Comprimir PDF.
4. PDF → HTML y PDF → Word.
5. PDF → Excel y PDF → PowerPoint.
6. Word / Excel / PowerPoint → PDF.
7. HTML → PDF.
8. Hub, SEO, legal, sitemap, home.

## Verificación

- Fixtures generados por script (PDFs con texto/imagen/tabla, un escaneo, uno con contraseña, uno corrupto, .docx/.xlsx/.pptx/.html) y los PDFs reales que me pases.
- Pruebas automáticas en el navegador del panel, como con las imágenes: resultado abre y tiene el tamaño esperado, límites (11 archivos, >50 MB), error en una fila sin parar la cola, .zip con nombres correctos, ahorro mostrado = peso real descargado.
- Ida y vuelta: docx→pdf→docx y pdf→jpg→pdf para detectar pérdidas.
- Comprobar en Network que **ningún archivo del usuario sale** y que los WASM solo cargan en su página.
- `pnpm build` limpio, sitemap con solo las páginas indexables, 375 px sin desbordes, consola limpia.

## Riesgos que conviene que conozcas

- **Calidad PDF→Excel/PowerPoint:** correcta en documentos simples, mediocre en maquetaciones complejas. Es lo que ofrece cualquier herramienta; la diferencia es que la nuestra lo dice.
- **Móvil:** LibreOffice WASM pesa mucho en RAM; en iPhone puede fallar. Se detecta y se avisa en vez de colgarse.
- **Dependencia de la CDN de ZetaOffice:** si cae, las 3 herramientas Office→PDF caen. Alternativa futura: alojar el motor en Cloudflare R2 (cuesta céntimos, mismo código).
- **`gemapdf` es joven:** por eso la Fase 0 es una puerta de salida, no un trámite.
