# Plan: Generador de códigos QR + OCR (imagen a texto)

Estado: **solo plan, nada implementado.** Pendiente de tu visto bueno.
Decisiones tomadas: QR **completo** (6 tipos, colores, logo, PNG + SVG) · OCR **español + inglés** · URLs **/generador-codigo-qr** y **/imagen-a-texto**.
Regla del proyecto: todo se procesa en el navegador, sin subir archivos, sin PDF.

---

## 1. Generador de código QR

### Qué hace
Convierte texto, enlaces o datos en un QR descargable. Se genera al escribir, sin botón y sin límite de usos.

### Tipos de contenido (pestañas)
| Tipo | Qué codifica |
|---|---|
| Enlace / texto | Cualquier URL o texto libre |
| WiFi | `WIFI:T:WPA;S:red;P:clave;;` (nombre, clave, cifrado, red oculta) |
| WhatsApp | `https://wa.me/número?text=mensaje` |
| Contacto (vCard) | Nombre, teléfono, correo, empresa, web |
| Correo | `mailto:` con asunto y mensaje |
| Teléfono / SMS | `tel:` y `sms:` |

### Personalización
- Color del código y del fondo (con aviso si el contraste es demasiado bajo para escanear).
- Tamaño de salida: 512 / 1024 / 2048 px.
- Estilo de los módulos: cuadrados o redondeados.
- Logo central opcional (se sube desde el dispositivo; el nivel de corrección de errores sube a H automáticamente).
- Fondo transparente opcional.
- Descarga: **PNG** y **SVG** (el SVG es lo que piden quienes imprimen).

### Tecnología (a confirmar al instalar)
- `uqr` (MIT, ~79 KB, sin dependencias): genera solo la matriz de módulos; el dibujo (canvas y SVG) lo hacemos nosotros, así tenemos control total de colores, esquinas redondeadas y logo.
- Alternativa descartada: `qr-code-styling` (515 KB) hace casi lo mismo pero pesa 6 veces más.
- Verificación: leer el QR generado con `BarcodeDetector` del navegador (Chromium) y comprobar que devuelve el texto original, en cada tipo y con logo.

### Qué NO se hace (y se dirá en la página)
- **QR dinámicos** (destino editable, estadísticas de escaneo): requieren servidor y redirección; no encajan con «todo en tu navegador». Los QR que se generan son estáticos y **no caducan nunca**, que además es un argumento de venta frente a los competidores de pago.

### Piezas del proyecto
- `src/lib/qr.ts` (payloads por tipo + matriz + dibujo canvas/SVG), `src/lib/qr-tool.ts` (controlador de la UI), `src/components/QrTool.astro`, `src/pages/generador-codigo-qr.astro` con contenido SEO propio (3 bloques, tabla, FAQ).
- Los textos de WiFi/WhatsApp/vCard se escapan según el estándar (`;`, `:`, `\`, `,`).

---

## 2. OCR: imagen a texto

### Qué hace
Extrae el texto de una foto o captura. Resultado en un cuadro editable con **Copiar** y **Descargar .txt**.

### Alcance
- Entrada: JPG, PNG, WebP, BMP, AVIF… (las mismas imágenes que ya soporta el sitio). Hasta 10 imágenes de 50 MB, resultado por imagen y un .txt/.zip conjunto.
- Idiomas: **español, inglés, o ambos a la vez** (selector). Español por defecto.
- Sin PDF (según tu indicación).

### Tecnología
- `tesseract.js` 7 (Apache-2.0) con motor `tesseract.js-core` y datos de idioma **alojados en tu propio dominio** (carpeta `public/ocr/`), nunca desde un CDN externo. Es lo que permite decir «tu imagen no sale de tu dispositivo» y comprobarlo en la pestaña de red.
- Pesos medidos (comprimidos): motor LSTM ~2,8 MB (.wasm) + trabajador ~0,1 MB + español `best_int` **2,0 MB** + inglés **2,9 MB**.
  - **Se descargan solo la primera vez que el usuario pulsa «Extraer texto»**, y el navegador los guarda en caché (IndexedDB y caché HTTP). No pesan nada en la carga de la página.
- Un script de `prebuild` copia esos ficheros de `node_modules` a `public/ocr/` (no se versionan). Cabecera `Cache-Control: immutable` en `_headers` para `/ocr/*`. Cada fichero queda muy por debajo del límite de 25 MB de Cloudflare Pages.
- Preprocesado en canvas antes de reconocer: corrección de orientación EXIF, escalado de imágenes pequeñas (el texto de menos de ~20 px de alto se lee mal), reducción de imágenes enormes (lado máximo ~3000 px, por velocidad) y, opcionalmente, mejora de contraste.
- Progreso real por fases: «Descargando el motor (solo la primera vez)» → «Leyendo» con porcentaje.

### Límites que se dirán con claridad
- Funciona muy bien con **texto impreso** (documentos, capturas, carteles, libros, facturas).
- **Manuscrito: resultado malo** (es una limitación conocida de Tesseract; ningún OCR gratuito en navegador lo resuelve). Se avisa en la página y en la herramienta.
- Fotos torcidas, con mala luz o muy borrosas bajan la precisión. Se muestra un indicador de confianza y consejos («recorta, endereza, más luz»).
- Tablas y columnas: se lee el texto, pero no se reconstruye la tabla.

### Piezas del proyecto
- `src/lib/ocr.ts` (preparación de imagen + llamada a tesseract), `src/lib/ocr-tool.ts` (UI: cola, progreso, resultado), `src/components/OcrTool.astro`, `src/pages/imagen-a-texto.astro`, `scripts/copy-ocr-assets.mjs`.
- Actualizar `privacidad.astro` (el motor de OCR se descarga de nuestro dominio y se guarda en caché local).

---

## 3. Integración y SEO
- **URLs:** `/generador-codigo-qr` y `/imagen-a-texto`. Van fuera de `/convertidores` porque no son conversiones; se enlazan desde la barra de navegación, la home y el hub.
- Ambas **indexables**, con contenido propio (400–600 palabras), tabla, FAQ y esquema `FAQPage`.
- Palabras que atacan: «generador de código QR», «crear QR gratis», «QR WiFi», «QR WhatsApp»; «imagen a texto», «OCR online gratis», «extraer texto de una imagen». **No tengo volúmenes reales de búsqueda** (hacen falta Google Keyword Planner o similar); la elección se basa en que son categorías de herramientas muy habituales y en la competencia que encontré.
- Fase posterior, solo si Search Console muestra demanda: páginas de «QR WiFi» y «QR WhatsApp» con contenido propio. No ahora: serían páginas casi duplicadas.

## 4. Competencia observada
- **QR:** casi todos los gratuitos ofrecen QR estáticos; los dinámicos piden cuenta o pago. Hay mucha competencia (Canva, QR Tiger, QR Code Monkey…). Nuestra ventaja: sin registro, sin marca de agua, sin caducidad, SVG gratis, y nada sale del navegador.
- **OCR:** existen varios OCR con Tesseract en el navegador (Abacktools, Poyo…) y grandes que **sí suben el archivo** (FreeConvert, Evernote). Nuestra ventaja: privacidad demostrable, sin límite de usos, español como idioma principal.

## 5. Pasos de implementación
1. Instalar `uqr`; crear `qr.ts` con los payloads y el dibujo; probar que cada QR se lee de vuelta.
2. UI del QR (pestañas, colores, tamaño, logo, descarga PNG/SVG) y página con contenido SEO.
3. Instalar `tesseract.js`; script que copia el motor y los idiomas a `public/ocr/`; cabeceras de caché.
4. `ocr.ts` + UI del OCR (cola, progreso, copiar, .txt, ZIP) y página con contenido SEO.
5. Navegación, home, hub, privacidad, `AGENTS.md`.
6. `pnpm build` (sitemap con las 2 páginas nuevas), pruebas en navegador (incluida la pestaña de red para comprobar que no sale nada ni se piden hosts externos), móvil 375 px, consola limpia.

## 6. Riesgos y qué no está verificado
- La velocidad del OCR depende del dispositivo: en el entorno de pruebas se medirá, pero en móviles lentos una página densa puede tardar decenas de segundos. Se mostrará progreso y se permitirá cancelar.
- Precisión real con tus documentos: se probará con capturas y fotos que tú me pases.
- Compatibilidad del trabajador de Tesseract con las cabeceras/CSP que sirvas en Cloudflare: se revisa `public/_headers` y se prueba el build de producción, no solo el modo desarrollo.
