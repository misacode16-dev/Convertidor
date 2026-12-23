/**
 * Fuente única de verdad de los convertidores.
 *
 * `priority: true` publica la página con contenido propio e indexable.
 * `priority: false` la deja funcionando pero con `noindex, follow` y fuera del
 * sitemap: 26 páginas calcadas serían doorway pages y competirían entre ellas.
 * Para promocionar una página basta con escribirle `body` y `faq` y cambiar
 * esta bandera.
 */
import type { FormatId } from '../lib/formats';

export interface FaqItem {
  q: string;
  a: string;
}

export interface Converter {
  slug: string;
  from: FormatId;
  to: FormatId;
  priority: boolean;
  /** Título de la pestaña y del resultado de búsqueda. */
  title: string;
  h1: string;
  description: string;
  /** Párrafo bajo el H1. */
  intro: string;
  /** Secciones de contenido propio. Solo en las prioritarias. */
  body?: { heading: string; text: string }[];
  /** Tabla comparativa del par de formatos. */
  table?: { label: string; from: string; to: string }[];
  faq?: FaqItem[];
  /** Slugs relacionados, para el enlazado interno. */
  related?: string[];
  /** Nota corta que se muestra en las tarjetas del listado. */
  note?: string;
}

const PRIVACY =
  'Las imágenes se procesan en tu propio navegador: no se suben a ningún servidor, no hace falta registrarse y no hay límite de usos.';

export const converters: Converter[] = [
  // ---------------------------------------------------------------- JPG → PNG
  {
    slug: 'jpg-a-png',
    from: 'jpg',
    to: 'png',
    priority: true,
    title: 'Convertir JPG a PNG online gratis · Sin subir archivos',
    h1: 'Convertir JPG a PNG',
    description:
      'Convierte JPG a PNG sin subir nada a ningún servidor. Hasta 10 imágenes de 50 MB, gratis, sin registro y sin límite de usos.',
    intro:
      'Pasa tus fotos y capturas JPG al formato PNG directamente en el navegador. Arrastra los archivos, descarga el resultado y listo.',
    body: [
      {
        heading: '¿Qué gana una imagen al pasar de JPG a PNG?',
        text: 'El JPG comprime con pérdida: cada vez que se guarda descarta información para ocupar menos, y eso deja halos y bordes sucios alrededor de los textos y las líneas finas. El PNG comprime sin pérdida, así que una vez convertida la imagen ya no se degrada por mucho que la vuelvas a abrir y guardar. Por eso el PNG es el formato correcto cuando vas a seguir editando la imagen, cuando contiene texto, capturas de pantalla, logotipos o gráficos, y cuando necesitas recortar el fondo más adelante.',
      },
      {
        heading: 'Lo que la conversión no puede hacer',
        text: 'Conviene decirlo claro, porque hay mucha confusión: convertir a PNG no recupera la calidad que el JPG ya perdió. Los bordes borrosos y los artefactos que ves en el original siguen ahí después de convertir, solo que ahora quedan congelados sin perder más. Tampoco añade transparencia: un JPG no guarda canal alfa, así que el PNG resultante tendrá el mismo fondo opaco. Si lo que quieres es quitar el fondo, primero conviértelo a PNG y luego bórralo en un editor.',
      },
      {
        heading: 'El archivo va a pesar más, y es normal',
        text: 'Al no descartar información, el PNG casi siempre ocupa más que el JPG de origen, y en fotografías con mucho detalle puede multiplicar el tamaño por tres o por cuatro. Es el precio de la compresión sin pérdida. Si el peso te importa más que la edición posterior, el WebP te da transparencia y calidad alta ocupando bastante menos.',
      },
    ],
    table: [
      { label: 'Tipo de compresión', from: 'Con pérdida', to: 'Sin pérdida' },
      { label: 'Transparencia', from: 'No', to: 'Sí' },
      { label: 'Peso del archivo', from: 'Menor', to: 'Mayor' },
      { label: 'Se degrada al reguardar', from: 'Sí', to: 'No' },
      { label: 'Mejor para', from: 'Fotografías', to: 'Textos, logos y capturas' },
    ],
    faq: [
      {
        q: '¿Convertir de JPG a PNG mejora la calidad de la imagen?',
        a: 'No. La conversión conserva exactamente los píxeles que tiene el JPG, incluidos sus defectos de compresión. Lo que consigues es que a partir de ahí la imagen deje de degradarse cada vez que la guardes.',
      },
      {
        q: '¿El PNG resultante tendrá el fondo transparente?',
        a: 'No de forma automática. El JPG no guarda información de transparencia, así que el PNG hereda el fondo opaco del original. El PNG sí admite transparencia, de modo que podrás borrar el fondo después con un editor.',
      },
      {
        q: '¿Por qué mi PNG pesa más que el JPG original?',
        a: 'Porque el PNG usa compresión sin pérdida y no descarta información. En fotografías es habitual que ocupe varias veces más. Si necesitas que pese poco, prueba con WebP, que mantiene la transparencia con archivos mucho más ligeros.',
      },
      {
        q: '¿Cuántas imágenes puedo convertir de una vez y cuánto cuesta?',
        a: 'Hasta 10 imágenes por tanda, de hasta 50 MB cada una, y las veces que quieras. Es gratis y no hace falta registrarse. Si conviertes varias, puedes descargarlas juntas en un archivo .zip.',
      },
      {
        q: '¿Mis fotos se suben a algún servidor?',
        a: 'No. La conversión ocurre dentro de tu navegador con tecnología WebAssembly, así que los archivos nunca salen de tu dispositivo. Puedes comprobarlo abriendo la pestaña «Red» de las herramientas de desarrollo de tu navegador: al convertir no se produce ninguna subida.',
      },
    ],
    related: ['png-a-jpg', 'jpg-a-webp', 'png-a-webp'],
  },

  // ---------------------------------------------------------------- PNG → JPG
  {
    slug: 'png-a-jpg',
    from: 'png',
    to: 'jpg',
    priority: true,
    title: 'Convertir PNG a JPG online gratis · Reduce el peso',
    h1: 'Convertir PNG a JPG',
    description:
      'Convierte PNG a JPG y reduce mucho el peso del archivo. Sin subir nada a ningún servidor, gratis y sin límite de usos.',
    intro:
      'Pasa tus imágenes PNG a JPG para que ocupen mucho menos. Ajusta la calidad si quieres afinar el equilibrio entre peso y nitidez.',
    body: [
      {
        heading: 'La razón habitual: el PNG pesa demasiado',
        text: 'Casi todo el mundo llega aquí con el mismo problema: un formulario, un correo o una plataforma que no acepta archivos tan grandes. El PNG guarda la imagen sin descartar nada, y en una fotografía eso se traduce en archivos enormes. El JPG comprime con pérdida y, en una foto normal, consigue reducir el peso entre un 70% y un 90% sin que la diferencia se aprecie a simple vista.',
      },
      {
        heading: 'Qué pasa con la transparencia',
        text: 'Esto es lo único que de verdad debes tener en cuenta. El JPG no admite canal alfa, así que la transparencia no puede sobrevivir a la conversión. Las zonas transparentes del PNG se rellenan con blanco al generar el JPG. Es lo que hace esta herramienta, porque la alternativa por defecto de muchos programas es rellenar con negro y el resultado suele ser una sorpresa desagradable. Si necesitas conservar el fondo transparente y a la vez reducir peso, convierte a WebP en lugar de a JPG.',
      },
      {
        heading: 'Cuándo no conviene convertir',
        text: 'El JPG no es buena idea para capturas de pantalla, logotipos, gráficos con zonas de color plano ni imágenes con mucho texto: la compresión con pérdida ensucia los bordes nítidos y el resultado se ve emborronado, a veces incluso ocupando más que el PNG original. Para ese tipo de imágenes, quédate en PNG y usa el compresor si el peso es un problema.',
      },
    ],
    table: [
      { label: 'Tipo de compresión', from: 'Sin pérdida', to: 'Con pérdida' },
      { label: 'Transparencia', from: 'Sí', to: 'No, se rellena de blanco' },
      { label: 'Peso del archivo', from: 'Mayor', to: 'Mucho menor' },
      { label: 'Calidad ajustable', from: 'No', to: 'Sí' },
      { label: 'Mejor para', from: 'Logos y capturas', to: 'Fotografías' },
    ],
    faq: [
      {
        q: '¿Qué pasa con el fondo transparente al convertir a JPG?',
        a: 'Se rellena de blanco, porque el formato JPG no guarda información de transparencia. Si necesitas conservarla y a la vez bajar el peso, convierte a WebP, que sí admite canal alfa.',
      },
      {
        q: '¿Cuánto peso voy a ahorrar?',
        a: 'Depende de la imagen, pero en fotografías es habitual pasar de varios megas a unos pocos cientos de kilobytes. La herramienta te muestra el peso original, el final y el porcentaje exacto de cada archivo.',
      },
      {
        q: '¿Qué calidad debo elegir?',
        a: 'El 80% es el punto en el que la pérdida deja de notarse a simple vista en la mayoría de fotos. Por debajo del 65% empiezan a verse bloques en los degradados y en las zonas de color uniforme.',
      },
      {
        q: '¿Se pierde calidad al convertir?',
        a: 'Sí, el JPG descarta información por definición. En una fotografía esa pérdida es prácticamente invisible al 80% de calidad. En capturas de pantalla o imágenes con texto sí se nota, y en esos casos es mejor quedarse en PNG.',
      },
      {
        q: '¿Puedo convertir varias imágenes a la vez?',
        a: 'Sí, hasta 10 por tanda, de hasta 50 MB cada una. Cuando hay más de una, aparece un botón para descargarlas todas juntas en un .zip.',
      },
    ],
    related: ['jpg-a-png', 'png-a-webp', 'jpg-a-webp'],
  },

  // --------------------------------------------------------------- WEBP → JPG
  {
    slug: 'webp-a-jpg',
    from: 'webp',
    to: 'jpg',
    priority: true,
    title: 'Convertir WebP a JPG online gratis · Abre tus imágenes',
    h1: 'Convertir WebP a JPG',
    description:
      'Convierte WebP a JPG para abrir esas imágenes en cualquier programa. Sin subir archivos, gratis y sin límite de usos.',
    intro:
      'Has descargado una imagen de internet y resulta que es .webp: muchos programas no la abren. Conviértela a JPG y vuelve a funcionar en todas partes.',
    body: [
      {
        heading: 'Por qué te has encontrado con un archivo .webp',
        text: 'WebP es un formato creado por Google para que las páginas web carguen más rápido: comprime mejor que el JPG a igualdad de calidad, así que la mayoría de sitios modernos lo sirven por defecto. El problema aparece al descargar la imagen, porque muchos programas de escritorio, gestores antiguos, plataformas de impresión y algunos sistemas de formularios todavía no lo reconocen. Pasarla a JPG resuelve el problema de compatibilidad de inmediato.',
      },
      {
        heading: 'Qué cambia en la imagen',
        text: 'Tanto el WebP como el JPG comprimen con pérdida, así que al convertir se vuelve a comprimir una imagen que ya estaba comprimida. Con la calidad al 85% o más la diferencia es inapreciable en una fotografía. Lo que sí vas a notar es el peso: como el WebP comprime mejor, el JPG resultante casi siempre ocupará más que el archivo del que partes. Es inevitable y es el precio de la compatibilidad.',
      },
      {
        heading: 'Si la imagen tenía transparencia',
        text: 'El WebP admite transparencia y el JPG no. Si el archivo original tenía zonas transparentes, aquí se rellenan de blanco. Cuando necesites conservarlas, convierte a PNG en lugar de a JPG: mantiene el canal alfa intacto y lo abre cualquier programa.',
      },
    ],
    table: [
      { label: 'Compatibilidad', from: 'Limitada fuera del navegador', to: 'Universal' },
      { label: 'Transparencia', from: 'Sí', to: 'No, se rellena de blanco' },
      { label: 'Peso del archivo', from: 'Menor', to: 'Mayor' },
      { label: 'Compresión', from: 'Con pérdida', to: 'Con pérdida' },
      { label: 'Mejor para', from: 'Webs rápidas', to: 'Compartir e imprimir' },
    ],
    faq: [
      {
        q: '¿Por qué no puedo abrir un archivo WebP?',
        a: 'Porque es un formato pensado para la web y muchos programas de escritorio, sobre todo los más antiguos, no lo reconocen. Los navegadores sí lo abren sin problema, pero visores de imágenes, editores veteranos y algunos servicios de impresión o de formularios no.',
      },
      {
        q: '¿Se pierde calidad al convertir de WebP a JPG?',
        a: 'Algo sí, porque se recomprime con pérdida una imagen que ya venía comprimida. Con la calidad al 85% o más, en una fotografía la diferencia no se aprecia a simple vista.',
      },
      {
        q: '¿El JPG va a pesar más que el WebP?',
        a: 'Lo normal es que sí. El WebP comprime mejor que el JPG a la misma calidad, así que el archivo resultante suele ser más grande. Lo ganas en compatibilidad.',
      },
      {
        q: '¿Y si la imagen tenía fondo transparente?',
        a: 'El JPG no admite transparencia, así que esas zonas se rellenan de blanco. Si necesitas conservarla, usa el convertidor de WebP a PNG.',
      },
      {
        q: '¿Hay algún límite de conversiones?',
        a: 'No. Puedes convertir las veces que quieras, hasta 10 imágenes por tanda y 50 MB por archivo, sin registrarte y sin coste.',
      },
    ],
    related: ['webp-a-png', 'jpg-a-webp', 'avif-a-jpg'],
  },

  // --------------------------------------------------------------- WEBP → PNG
  {
    slug: 'webp-a-png',
    from: 'webp',
    to: 'png',
    priority: true,
    title: 'Convertir WebP a PNG online gratis · Conserva la transparencia',
    h1: 'Convertir WebP a PNG',
    description:
      'Convierte WebP a PNG conservando la transparencia y sin volver a comprimir. Sin subir archivos, gratis y sin límite de usos.',
    intro:
      'Pasa tus imágenes WebP a PNG manteniendo intacto el fondo transparente, para poder abrirlas y editarlas en cualquier programa.',
    body: [
      {
        heading: 'La opción correcta cuando hay transparencia de por medio',
        text: 'Si el WebP que quieres convertir tiene el fondo transparente (un logotipo recortado, un icono, un adhesivo), el PNG es el destino adecuado y no el JPG. El PNG conserva el canal alfa píxel a píxel, así que el recorte llega intacto. El JPG, en cambio, rellenaría de blanco todo lo que fuese transparente y tendrías que rehacer el recorte.',
      },
      {
        heading: 'A partir de aquí ya no se pierde nada más',
        text: 'El WebP del que partes comprime con pérdida, así que lo que haya perdido ya no vuelve. Pero el PNG es un formato sin pérdida: la conversión copia los píxeles tal cual, sin añadir ni un artefacto nuevo, y a partir de ese momento puedes abrir, editar y volver a guardar el archivo tantas veces como quieras sin que se degrade.',
      },
      {
        heading: 'Cuenta con que el archivo crecerá',
        text: 'El PNG no descarta información, así que ocupará más que el WebP original, y bastante más si se trata de una fotografía. En logotipos, iconos y gráficos con zonas de color plano la diferencia es mucho menor, porque es justo el tipo de imagen que el PNG comprime bien. Si el resultado te parece demasiado pesado, pásalo por el compresor: reduce el PNG sin tocar un solo píxel.',
      },
    ],
    table: [
      { label: 'Compatibilidad', from: 'Limitada fuera del navegador', to: 'Universal' },
      { label: 'Transparencia', from: 'Sí', to: 'Sí, se conserva' },
      { label: 'Tipo de compresión', from: 'Con pérdida', to: 'Sin pérdida' },
      { label: 'Peso del archivo', from: 'Menor', to: 'Mayor' },
      { label: 'Mejor para', from: 'Webs rápidas', to: 'Editar y archivar' },
    ],
    faq: [
      {
        q: '¿Se conserva la transparencia al convertir WebP a PNG?',
        a: 'Sí, intacta. El PNG guarda el canal alfa igual que el WebP, así que el recorte y los bordes suavizados llegan exactamente como estaban.',
      },
      {
        q: '¿Pierdo calidad en la conversión?',
        a: 'No se añade ninguna pérdida nueva. El PNG es un formato sin pérdida y copia los píxeles tal cual. Lo que el WebP original ya hubiera descartado al comprimirse no se puede recuperar.',
      },
      {
        q: '¿Conviene PNG o JPG para un WebP?',
        a: 'PNG si la imagen tiene transparencia, texto, líneas finas o la vas a editar. JPG si es una fotografía y lo que te importa es que pese poco.',
      },
      {
        q: '¿Por qué el PNG pesa tanto más?',
        a: 'Porque no descarta información. En logotipos y gráficos la diferencia es pequeña; en fotografías puede multiplicarse varias veces. Si el peso te preocupa, pasa el resultado por el compresor de imágenes.',
      },
      {
        q: '¿Las imágenes se suben a algún sitio?',
        a: 'No. Todo ocurre dentro de tu navegador, sin registro y sin límite de conversiones. Los archivos no salen de tu dispositivo en ningún momento.',
      },
    ],
    related: ['webp-a-jpg', 'png-a-webp', 'avif-a-png'],
  },

  // --------------------------------------------------------------- JPG → WEBP
  {
    slug: 'jpg-a-webp',
    from: 'jpg',
    to: 'webp',
    priority: true,
    title: 'Convertir JPG a WebP online gratis · Imágenes más ligeras',
    h1: 'Convertir JPG a WebP',
    description:
      'Convierte JPG a WebP y reduce el peso de tus imágenes sin perder nitidez. Sin subir archivos, gratis y sin límite de usos.',
    intro:
      'Pasa tus fotos JPG a WebP para que tu web cargue más rápido. Mismo aspecto, archivos entre un 25% y un 35% más ligeros.',
    body: [
      {
        heading: 'Para qué sirve de verdad el WebP',
        text: 'WebP es el formato que Google creó para acelerar la carga de las páginas, y a igualdad de calidad visual genera archivos notablemente más pequeños que el JPG. Como el peso de las imágenes es uno de los factores que más afecta a la velocidad de una web, y la velocidad influye en el posicionamiento, convertir el catálogo de imágenes a WebP suele ser una de las optimizaciones con mejor retorno que puedes hacer en un sitio.',
      },
      {
        heading: 'Compatibilidad: ya no es un problema',
        text: 'Todos los navegadores actuales abren WebP sin complicaciones, así que para uso web puedes convertir con tranquilidad. Donde sí conviene ser prudente es fuera del navegador: algunos programas de escritorio, servicios de impresión y plataformas de terceros todavía no lo admiten. Si la imagen va a acabar en manos de otra persona que la abrirá con su propio software, quédate en JPG.',
      },
      {
        heading: 'Qué calidad elegir',
        text: 'Al convertir de JPG a WebP se recomprime una imagen que ya venía comprimida con pérdida, así que no conviene bajar mucho el ajuste. Entre 80% y 85% obtienes un ahorro de peso claro sin que se note la diferencia. Por debajo del 70% empiezan a aparecer bloques visibles en cielos, degradados y zonas de color uniforme.',
      },
    ],
    table: [
      { label: 'Peso a igual calidad', from: 'Referencia', to: 'Entre 25% y 35% menos' },
      { label: 'Transparencia', from: 'No', to: 'Sí' },
      { label: 'Soporte en navegadores', from: 'Universal', to: 'Todos los actuales' },
      { label: 'Soporte en escritorio', from: 'Universal', to: 'Parcial' },
      { label: 'Mejor para', from: 'Compartir e imprimir', to: 'Webs rápidas' },
    ],
    faq: [
      {
        q: '¿Cuánto peso ahorra el WebP frente al JPG?',
        a: 'A la misma calidad visual suele quedarse entre un 25% y un 35% por debajo, aunque el resultado concreto depende de cada imagen. La herramienta te muestra el porcentaje real de cada archivo convertido.',
      },
      {
        q: '¿Todos los navegadores abren WebP?',
        a: 'Sí, todos los navegadores actuales lo admiten. Donde la compatibilidad sigue siendo irregular es en programas de escritorio y en algunos servicios de impresión o formularios.',
      },
      {
        q: '¿Se pierde calidad al pasar de JPG a WebP?',
        a: 'Se recomprime con pérdida, así que algo se pierde. Con el ajuste en 80% o más la diferencia no es apreciable a simple vista en fotografías.',
      },
      {
        q: '¿Debería convertir las imágenes de mi web a WebP?',
        a: 'Para fotografías y elementos gráficos, en general sí: pesan menos y la página carga antes, lo que mejora la experiencia y ayuda al posicionamiento. Conviene conservar el original por si necesitas regenerar las imágenes más adelante.',
      },
      {
        q: '¿Puedo convertir muchas imágenes de golpe?',
        a: 'Hasta 10 por tanda, de 50 MB cada una, tantas tandas como quieras. Con varias imágenes aparece la descarga conjunta en .zip.',
      },
    ],
    related: ['png-a-webp', 'webp-a-jpg', 'jpg-a-avif'],
  },

  // --------------------------------------------------------------- PNG → WEBP
  {
    slug: 'png-a-webp',
    from: 'png',
    to: 'webp',
    priority: true,
    title: 'Convertir PNG a WebP online gratis · Sin perder transparencia',
    h1: 'Convertir PNG a WebP',
    description:
      'Convierte PNG a WebP conservando la transparencia y reduciendo mucho el peso. Sin subir archivos, gratis y sin límite de usos.',
    intro:
      'Reduce el peso de tus PNG manteniendo el fondo transparente. Es la conversión que más ahorra sin renunciar al canal alfa.',
    body: [
      {
        heading: 'Lo mejor de los dos formatos',
        text: 'Esta es, probablemente, la conversión más rentable de todas. El PNG tiene lo que necesitas (transparencia) pero pesa mucho; el JPG pesa poco pero no admite transparencia. El WebP resuelve el dilema: conserva el canal alfa igual que el PNG y comprime como el JPG. En logotipos, iconos y gráficos con transparencia es habitual bajar el peso entre un 60% y un 80% sin que se note ninguna diferencia.',
      },
      {
        heading: 'Con pérdida o sin ella',
        text: 'El WebP admite los dos modos. Esta herramienta usa el modo con pérdida y te deja controlar la calidad, que es lo que de verdad reduce el peso. Si pones el deslizador al 100% obtienes la máxima fidelidad posible. Para gráficos con bordes muy nítidos conviene no bajar del 85%, porque la compresión con pérdida tiende a ensuciar precisamente ese tipo de contornos.',
      },
      {
        heading: 'Cuándo quedarse en PNG',
        text: 'Si la imagen va a salir del navegador (un cliente que la abrirá en su ordenador, un archivo para imprenta, una plataforma que no acepta WebP), quédate en PNG. Y si solo quieres que tu PNG pese menos pero sin cambiar de formato, el compresor lo reduce a una paleta de hasta 256 colores y lo reoptimiza, con un ahorro que suele superar el 60% en logotipos y capturas.',
      },
    ],
    table: [
      { label: 'Transparencia', from: 'Sí', to: 'Sí, se conserva' },
      { label: 'Tipo de compresión', from: 'Sin pérdida', to: 'Con pérdida ajustable' },
      { label: 'Peso del archivo', from: 'Alto', to: 'Entre 60% y 80% menos' },
      { label: 'Soporte en escritorio', from: 'Universal', to: 'Parcial' },
      { label: 'Mejor para', from: 'Editar y archivar', to: 'Webs rápidas' },
    ],
    faq: [
      {
        q: '¿El WebP conserva la transparencia del PNG?',
        a: 'Sí, por completo. Es la principal ventaja frente al JPG, que rellenaría de blanco todas las zonas transparentes.',
      },
      {
        q: '¿Cuánto peso se ahorra?',
        a: 'En logotipos, iconos y gráficos con transparencia es habitual reducir entre un 60% y un 80%. En fotografías el ahorro también es grande. La herramienta muestra el porcentaje exacto de cada archivo.',
      },
      {
        q: '¿Qué calidad conviene para gráficos con bordes nítidos?',
        a: 'No bajes del 85%. La compresión con pérdida ensucia precisamente los contornos muy definidos, que es lo que más se nota en logotipos e iconos.',
      },
      {
        q: '¿Y si solo quiero que mi PNG pese menos, sin cambiar de formato?',
        a: 'Usa el compresor de imágenes: reduce el PNG a una paleta de hasta 256 colores y lo reoptimiza, así que el archivo baja mucho de peso sin que se note la diferencia.',
      },
      {
        q: '¿Se suben mis archivos a internet?',
        a: 'No. Todo se procesa en tu navegador. Las imágenes no salen de tu dispositivo y no hay límite de conversiones.',
      },
    ],
    related: ['jpg-a-webp', 'webp-a-png', 'png-a-jpg'],
  },

  // --------------------------------------------------------------- AVIF → JPG
  {
    slug: 'avif-a-jpg',
    from: 'avif',
    to: 'jpg',
    priority: true,
    title: 'Convertir AVIF a JPG online gratis · Abre archivos .avif',
    h1: 'Convertir AVIF a JPG',
    description:
      'Convierte AVIF a JPG para abrir esas imágenes en cualquier programa. Sin subir archivos, gratis y sin límite de usos.',
    intro:
      '¿Has descargado un archivo .avif y no se abre en tu ordenador? Conviértelo a JPG y volverá a funcionar en cualquier parte.',
    body: [
      {
        heading: 'Qué es un archivo AVIF y por qué no se abre',
        text: 'AVIF es el formato de imagen más moderno de los que se usan hoy en la web, derivado del códec de vídeo AV1. Comprime incluso mejor que el WebP, así que cada vez más sitios lo utilizan para que sus páginas carguen rápido. El inconveniente es el mismo que tuvo el WebP en su día: los navegadores lo abren, pero gran parte del software de escritorio, los visores de imágenes y las plataformas de terceros todavía no lo reconocen, y al descargar la imagen te quedas con un archivo que tu ordenador no sabe mostrar.',
      },
      {
        heading: 'El JPG es la salida más segura',
        text: 'Si lo que necesitas es que la imagen funcione en todas partes (adjuntarla a un correo, subirla a un formulario, enviarla a imprenta, abrirla en un programa antiguo), el JPG es el destino correcto: lo abre absolutamente todo. Eso sí, al ser el AVIF tan eficiente, el JPG resultante pesará bastante más que el archivo de origen. Es el intercambio: compatibilidad total a cambio de tamaño.',
      },
      {
        heading: 'Si la imagen tiene transparencia, usa PNG',
        text: 'El AVIF admite canal alfa y el JPG no, así que las zonas transparentes se rellenan de blanco al convertir. Cuando el archivo sea un logotipo o una imagen recortada, convierte a PNG en lugar de a JPG y el recorte llegará intacto.',
      },
    ],
    table: [
      { label: 'Compatibilidad', from: 'Solo navegadores modernos', to: 'Universal' },
      { label: 'Transparencia', from: 'Sí', to: 'No, se rellena de blanco' },
      { label: 'Peso del archivo', from: 'Muy bajo', to: 'Bastante mayor' },
      { label: 'Compresión', from: 'Con pérdida', to: 'Con pérdida' },
      { label: 'Mejor para', from: 'Webs muy rápidas', to: 'Compartir e imprimir' },
    ],
    faq: [
      {
        q: '¿Qué es un archivo AVIF?',
        a: 'Es un formato de imagen moderno basado en el códec de vídeo AV1. Comprime mejor que el JPG y que el WebP, por eso lo usan cada vez más páginas web para cargar rápido.',
      },
      {
        q: '¿Por qué no puedo abrir un AVIF en mi ordenador?',
        a: 'Porque buena parte del software de escritorio y de los visores de imágenes aún no lo admite, aunque los navegadores actuales sí lo abren. Convertirlo a JPG resuelve el problema de inmediato.',
      },
      {
        q: '¿El JPG va a pesar más que el AVIF?',
        a: 'Sí, y la diferencia suele ser notable, porque el AVIF comprime mucho mejor. A cambio obtienes un archivo que abre cualquier programa.',
      },
      {
        q: '¿Se pierde calidad al convertir?',
        a: 'Se recomprime con pérdida una imagen que ya venía comprimida. Con el ajuste de calidad en 85% o más, en una fotografía la diferencia no se aprecia.',
      },
      {
        q: '¿Y si el AVIF tiene fondo transparente?',
        a: 'El JPG no admite transparencia y esas zonas se rellenan de blanco. Usa el convertidor de AVIF a PNG para conservarla.',
      },
    ],
    related: ['avif-a-png', 'webp-a-jpg', 'jpg-a-avif'],
  },

  // --------------------------------------------------------------- AVIF → PNG
  {
    slug: 'avif-a-png',
    from: 'avif',
    to: 'png',
    priority: true,
    title: 'Convertir AVIF a PNG online gratis · Con transparencia',
    h1: 'Convertir AVIF a PNG',
    description:
      'Convierte AVIF a PNG conservando la transparencia y sin recomprimir. Sin subir archivos, gratis y sin límite de usos.',
    intro:
      'Pasa tus archivos .avif a PNG manteniendo el fondo transparente, para abrirlos y editarlos en cualquier programa.',
    body: [
      {
        heading: 'Cuándo elegir PNG en lugar de JPG',
        text: 'Si el AVIF que quieres convertir tiene zonas transparentes, o si contiene texto, líneas finas, capturas de pantalla o gráficos con colores planos, el PNG es la elección correcta. Conserva el canal alfa tal cual y, al ser un formato sin pérdida, no añade los bordes sucios que el JPG dejaría alrededor de los contornos nítidos.',
      },
      {
        heading: 'Una conversión que no degrada nada más',
        text: 'El AVIF del que partes ya comprimió con pérdida, y eso no se puede deshacer. Pero el PNG copia los píxeles exactamente como están, sin añadir una sola pérdida nueva. A partir de la conversión tienes un archivo estable que puedes abrir, editar y volver a guardar tantas veces como quieras sin que se degrade.',
      },
      {
        heading: 'El archivo va a crecer bastante',
        text: 'El AVIF es uno de los formatos que mejor comprimen que existen y el PNG no descarta nada, así que la diferencia de tamaño será grande, sobre todo en fotografías. En gráficos, logotipos e imágenes con pocos colores el salto es mucho menor. Si el resultado te pesa demasiado, el compresor reduce el PNG a una paleta de colores y suele recortar un porcentaje notable.',
      },
    ],
    table: [
      { label: 'Compatibilidad', from: 'Solo navegadores modernos', to: 'Universal' },
      { label: 'Transparencia', from: 'Sí', to: 'Sí, se conserva' },
      { label: 'Tipo de compresión', from: 'Con pérdida', to: 'Sin pérdida' },
      { label: 'Peso del archivo', from: 'Muy bajo', to: 'Bastante mayor' },
      { label: 'Mejor para', from: 'Webs muy rápidas', to: 'Editar y archivar' },
    ],
    faq: [
      {
        q: '¿El PNG conserva la transparencia del AVIF?',
        a: 'Sí, intacta. El PNG guarda el canal alfa igual que el AVIF, así que los recortes y los bordes suavizados llegan sin cambios.',
      },
      {
        q: '¿AVIF a PNG o AVIF a JPG?',
        a: 'PNG si hay transparencia, texto, líneas finas o vas a editar la imagen. JPG si es una fotografía y lo que te importa es que el archivo pese poco.',
      },
      {
        q: '¿Pierdo calidad al convertir a PNG?',
        a: 'No se añade ninguna pérdida nueva, porque el PNG es un formato sin pérdida. Lo que el AVIF original hubiera descartado al comprimirse no se puede recuperar.',
      },
      {
        q: '¿Por qué el PNG pesa tantísimo más?',
        a: 'Porque el AVIF es uno de los formatos más eficientes que existen y el PNG no descarta información. En fotografías la diferencia es enorme; en gráficos, mucho menor.',
      },
      {
        q: '¿Funciona si mi navegador no abre archivos AVIF?',
        a: 'Sí. Cuando el navegador no sabe descodificar AVIF, la herramienta usa un descodificador propio en WebAssembly. Todo sigue ocurriendo dentro de tu dispositivo.',
      },
    ],
    related: ['avif-a-jpg', 'webp-a-png', 'png-a-avif'],
  },

  // ---------------------------------------------------------------- SVG → PNG
  {
    slug: 'svg-a-png',
    from: 'svg',
    to: 'png',
    priority: true,
    title: 'Convertir SVG a PNG online gratis · Sin subir archivos',
    h1: 'Convertir SVG a PNG',
    description:
      'Convierte SVG a PNG con transparencia y al tamaño que elijas, sin subir nada a ningún servidor. Hasta 10 archivos, gratis y sin límite de usos.',
    intro:
      'Pasa tus logotipos, iconos e ilustraciones SVG a PNG directamente en el navegador. Elige el ancho en píxeles, conserva la transparencia y descarga el resultado.',
    body: [
      {
        heading: 'Por qué hay que convertir un SVG a PNG',
        text: 'El SVG es un formato vectorial: en lugar de píxeles guarda las instrucciones para dibujar la imagen, y por eso se ve nítido a cualquier tamaño. El problema es que no todo el mundo lo acepta. Muchas redes sociales, aplicaciones de mensajería, plataformas de anuncios, editores de documentos y formularios de subida solo admiten imágenes de píxeles. El PNG es la salida más segura: lo abre cualquier programa y conserva la transparencia del original, así que un logotipo sin fondo sigue sin fondo.',
      },
      {
        heading: 'Elige bien el ancho: el PNG ya no se puede ampliar',
        text: 'Un SVG no tiene un tamaño fijo en píxeles, así que al convertirlo tienes que decidirlo tú. Esa es la decisión que más importa: un PNG de píxeles se ve borroso si luego lo amplías, justo lo que el SVG evitaba. Como guía, 512 px sirve para iconos y avatares, 1024 px para la mayoría de usos en web, 2048 px para pantallas de alta densidad y 4096 px para impresión o cuando vayas a recortar y ampliar. Si dudas, elige el mayor que necesites: siempre puedes reducirlo después, pero no al revés.',
      },
      {
        heading: 'Lo que puede salir distinto del original',
        text: 'La conversión dibuja el SVG con el motor del navegador, igual que si lo abrieras en una pestaña. Dos cosas pueden cambiar. Si el SVG usa una tipografía que no está incrustada en el archivo, el texto aparecerá con una fuente de reserva; la solución es convertir el texto a trazados en tu editor antes de exportar. Y las imágenes enlazadas desde una dirección externa no se cargan, porque el SVG se dibuja de forma aislada y sin conexiones, que además es lo que lo hace seguro de abrir.',
      },
    ],
    table: [
      { label: 'Tipo de imagen', from: 'Vectorial', to: 'De píxeles' },
      { label: 'Escala sin perder nitidez', from: 'Sí', to: 'No' },
      { label: 'Transparencia', from: 'Sí', to: 'Sí' },
      { label: 'Compatibilidad', from: 'Navegadores y programas de diseño', to: 'Prácticamente todo' },
      { label: 'Mejor para', from: 'Logotipos, iconos, ilustraciones', to: 'Redes, correo, documentos' },
    ],
    faq: [
      {
        q: '¿El PNG conserva la transparencia del SVG?',
        a: 'Sí. Las zonas del SVG sin color de fondo salen transparentes en el PNG, así que un logotipo sin fondo se puede poner sobre cualquier color o fotografía.',
      },
      {
        q: '¿Qué ancho debo elegir?',
        a: 'Depende del uso: 512 px para iconos, 1024 px para web, 2048 px para pantallas de alta densidad y 4096 px para imprimir. La altura se calcula sola respetando la proporción del SVG.',
      },
      {
        q: '¿Por qué el texto de mi SVG sale con otra letra?',
        a: 'Porque el SVG pedía una fuente que no está dentro del archivo y tu navegador usó otra. En tu editor (Inkscape, Illustrator, Figma) convierte el texto a trazados o incrusta la fuente, y vuelve a convertir.',
      },
      {
        q: '¿Se sube mi SVG a algún servidor?',
        a: 'No. El archivo se dibuja y se convierte en tu navegador, así que no sale de tu dispositivo. Puedes convertir hasta 10 archivos a la vez y descargarlos juntos en un .zip.',
      },
    ],
    related: ['svg-a-jpg', 'png-a-svg', 'png-a-webp'],
  },

  // ---------------------------------------------------------------- SVG → JPG
  {
    slug: 'svg-a-jpg',
    from: 'svg',
    to: 'jpg',
    priority: true,
    title: 'Convertir SVG a JPG online gratis · Sin subir archivos',
    h1: 'Convertir SVG a JPG',
    description:
      'Convierte SVG a JPG con el tamaño y la calidad que elijas, sin subir nada. Hasta 10 archivos, gratis y sin límite de usos.',
    intro:
      'Pasa tus SVG a JPG en el navegador. La transparencia se rellena de blanco, porque el JPG no la admite, y tú eliges el ancho y la calidad.',
    body: [
      {
        heading: 'Cuándo conviene JPG y cuándo PNG',
        text: 'Si lo que quieres es un archivo ligero para compartir, el JPG ocupa bastante menos que el PNG, sobre todo con ilustraciones que tienen degradados, sombras o muchos colores. A cambio, el JPG comprime con pérdida y no admite transparencia. Para un logotipo que vaya sobre fondos de colores te conviene más el PNG; para una ilustración o un banner que ya lleva su propio fondo, el JPG es una buena opción.',
      },
      {
        heading: 'Qué pasa con la transparencia',
        text: 'Un SVG suele tener zonas transparentes, y el JPG no sabe guardarlas. Para que no salgan en negro, la herramienta rellena la transparencia con fondo blanco antes de convertir. Si tu diseño es blanco o muy claro, comprueba el resultado, porque sobre un fondo blanco puede perderse. En ese caso, usa PNG o añade antes un fondo de color en tu editor.',
      },
      {
        heading: 'Tamaño y calidad: dos ajustes distintos',
        text: 'El ancho decide cuántos píxeles tiene la imagen; la calidad decide cuánta información descarta el JPG al guardar. Un 80 % de calidad es el equilibrio habitual: el archivo baja mucho de peso sin que se noten defectos. Sube a 90 % si la imagen tiene texto o líneas finas, que son lo primero que se ensucia al comprimir.',
      },
    ],
    table: [
      { label: 'Tipo de imagen', from: 'Vectorial', to: 'De píxeles' },
      { label: 'Transparencia', from: 'Sí', to: 'No (fondo blanco)' },
      { label: 'Compresión', from: 'Sin pérdida', to: 'Con pérdida' },
      { label: 'Escala sin perder nitidez', from: 'Sí', to: 'No' },
      { label: 'Mejor para', from: 'Logotipos e iconos', to: 'Ilustraciones y banners' },
    ],
    faq: [
      {
        q: '¿Por qué mi JPG tiene fondo blanco?',
        a: 'Porque el JPG no admite transparencia. La herramienta rellena de blanco las zonas transparentes del SVG para que no aparezcan en negro. Si necesitas conservar la transparencia, convierte a PNG.',
      },
      {
        q: '¿Se pierde calidad al pasar de SVG a JPG?',
        a: 'Sí, de dos maneras: el SVG pasa a píxeles, así que ya no escala, y el JPG añade una pequeña pérdida de compresión. Con ancho suficiente y calidad del 80 % al 90 %, la diferencia es difícil de notar.',
      },
      {
        q: '¿Qué ancho elijo para la web?',
        a: 'Con 1024 px basta para la mayoría de usos. Si la imagen se va a ver a pantalla completa o en pantallas de alta densidad, usa 2048 px.',
      },
      {
        q: '¿Mis archivos se suben a un servidor?',
        a: 'No. La conversión ocurre en tu navegador y los archivos no salen de tu dispositivo. No hay registro ni límite de usos.',
      },
    ],
    related: ['svg-a-png', 'png-a-svg', 'png-a-jpg'],
  },

  // ---------------------------------------------------------------- PNG → SVG
  {
    slug: 'png-a-svg',
    from: 'png',
    to: 'svg',
    priority: true,
    title: 'Convertir PNG a SVG online gratis · Vectorizar sin subir archivos',
    h1: 'Convertir PNG a SVG',
    description:
      'Vectoriza tus PNG a SVG en el navegador, sin subir archivos. Ideal para logotipos e iconos. Hasta 10 imágenes, gratis y sin límite de usos.',
    intro:
      'Convierte un PNG en un SVG vectorial que se puede ampliar sin perder nitidez. Elige el tipo de imagen y descarga el resultado, sin subir nada.',
    body: [
      {
        heading: 'Qué hace realmente esta conversión',
        text: 'Pasar de PNG a SVG no es un cambio de formato como los demás. Un PNG es una cuadrícula de píxeles y un SVG es una lista de formas, así que la herramienta tiene que detectar los contornos de la imagen y dibujarlos como curvas de color. A eso se le llama vectorizar. El resultado es una imagen que se ve igual de nítida al ampliarla, y cuyo código se puede abrir y retocar en Inkscape, Illustrator o Figma.',
      },
      {
        heading: 'Funciona muy bien con logotipos e iconos, mal con fotografías',
        text: 'La vectorización brilla con imágenes de pocos colores planos y bordes definidos: logotipos, iconos, sellos, firmas, siluetas y dibujos de línea. Con una fotografía no hay formas que detectar, y lo que sale es una versión posterizada, hecha a manchas de color y con un archivo mucho más pesado. Si tu imagen es una foto, el SVG no es el formato adecuado. Elige en la herramienta el tipo que mejor se parezca a la tuya: «Logotipo o icono», «Ilustración con más detalle» o «Blanco y negro».',
      },
      {
        heading: 'Lo que debes revisar en el resultado',
        text: 'Una vectorización automática siempre simplifica: los colores se reducen a un número limitado, las motas de unos pocos píxeles desaparecen y las curvas se suavizan. Si tu PNG tiene un fondo de color, ese fondo se convertirá en una forma más del SVG, que puedes borrar en un editor. Y no esperes capas ordenadas ni nombres de objeto: es un trazado automático, pensado como punto de partida que se retoca, no como sustituto del archivo original del diseñador.',
      },
    ],
    table: [
      { label: 'Tipo de imagen', from: 'De píxeles', to: 'Vectorial' },
      { label: 'Escala sin perder nitidez', from: 'No', to: 'Sí' },
      { label: 'Editable por formas y colores', from: 'No', to: 'Sí' },
      { label: 'Fotografías', from: 'Ideal', to: 'No recomendado' },
      { label: 'Mejor para', from: 'Fotos y capturas', to: 'Logotipos e iconos' },
    ],
    faq: [
      {
        q: '¿Qué tipo de imágenes se pueden convertir bien a SVG?',
        a: 'Las de pocos colores y bordes definidos: logotipos, iconos, firmas, sellos y dibujos. Las fotografías y las imágenes con degradados complejos salen posterizadas y con un peso mucho mayor.',
      },
      {
        q: '¿El SVG resultante se ve igual que el PNG?',
        a: 'Se parece mucho en logotipos e iconos, pero no es idéntico: la vectorización reduce los colores y suaviza las curvas. Si ves diferencias, prueba otro tipo de imagen en la herramienta, como «Ilustración con más detalle», que usa más colores.',
      },
      {
        q: '¿Por qué mi SVG tiene un cuadrado de fondo?',
        a: 'En los modos «Logotipo o icono» e «Ilustración con más detalle», un fondo de color se traza como una forma más. Puedes borrarlo en Inkscape, Illustrator o Figma, o usar «Blanco y negro», que descarta el fondo. Si el PNG ya tenía el fondo transparente, el SVG también lo tendrá.',
      },
      {
        q: '¿Puedo vectorizar mi firma y que quede con fondo transparente?',
        a: 'Sí. Con la opción «Blanco y negro» la herramienta separa la tinta del papel, aunque la firma esté fotografiada con sombras o el papel sea gris, y entrega solo el trazo en negro sobre fondo transparente. Así puedes ponerla encima de un documento, una web o un PDF sin recuadro blanco. Funciona mejor con una foto nítida y bien iluminada.',
      },
      {
        q: '¿Se sube mi imagen a algún servidor?',
        a: 'No. La vectorización se hace en tu navegador, así que tu imagen no sale de tu dispositivo. Puedes vectorizar hasta 10 archivos a la vez, de hasta 50 MB cada uno.',
      },
      {
        q: '¿Puedo ampliar el SVG sin que se vea borroso?',
        a: 'Sí, esa es la gran ventaja: al estar hecho de curvas, se puede ampliar a cualquier tamaño sin perder nitidez. Eso sí, solo se verá tan bien como el trazado automático haya conseguido copiar el original.',
      },
    ],
    related: ['jpg-a-svg', 'svg-a-png', 'png-a-webp'],
  },

  // ---------------------------------------------------------------- JPG → SVG
  {
    slug: 'jpg-a-svg',
    from: 'jpg',
    to: 'svg',
    priority: true,
    title: 'Convertir JPG a SVG online gratis · Vectorizar sin subir archivos',
    h1: 'Convertir JPG a SVG',
    description:
      'Vectoriza tus JPG a SVG en el navegador, sin subir archivos. Mejor con logotipos y dibujos. Hasta 10 imágenes, gratis y sin límite de usos.',
    intro:
      'Convierte un JPG en un SVG vectorial en tu navegador. Funciona mejor con logotipos, dibujos y escaneos de pocos colores.',
    body: [
      {
        heading: 'Vectorizar un JPG: qué esperar',
        text: 'Convertir un JPG a SVG consiste en detectar los contornos de la imagen y redibujarlos como curvas de color, algo que se llama vectorizar. Con un logotipo, una firma o un dibujo sobre fondo liso el resultado puede ser muy bueno, y se puede ampliar a cualquier tamaño sin perder nitidez. Con una fotografía, en cambio, el resultado es una versión posterizada y mucho más pesada, y casi nunca compensa.',
      },
      {
        heading: 'El JPG añade un problema que el PNG no tiene',
        text: 'El JPG comprime con pérdida y deja un ligero ruido alrededor de los bordes, aunque no se vea a simple vista. Al vectorizar, ese ruido puede aparecer como pequeñas manchas de color o contornos algo temblorosos. Si tienes el logotipo original en PNG, úsalo mejor que el JPG. Si solo tienes el JPG, la opción «Blanco y negro» o «Logotipo o icono» suele limpiar bien ese ruido, porque agrupa los colores parecidos en uno.',
      },
      {
        heading: 'Cuándo tiene sentido hacerlo',
        text: 'Es útil para recuperar un logotipo del que solo tienes una imagen, para preparar un diseño que se va a cortar o grabar, o para tener una versión que se amplíe a un cartel sin ver los píxeles. No lo es para reducir el peso de una foto ni para «mejorar su calidad»: el SVG no puede añadir detalle que el JPG no tenía.',
      },
    ],
    table: [
      { label: 'Tipo de imagen', from: 'De píxeles', to: 'Vectorial' },
      { label: 'Compresión', from: 'Con pérdida', to: 'Sin pérdida (curvas)' },
      { label: 'Escala sin perder nitidez', from: 'No', to: 'Sí' },
      { label: 'Fotografías', from: 'Ideal', to: 'No recomendado' },
      { label: 'Mejor para', from: 'Fotos', to: 'Logotipos y dibujos' },
    ],
    faq: [
      {
        q: '¿Mejora la calidad al pasar de JPG a SVG?',
        a: 'No añade detalle que el JPG no tenga. Lo que consigues es que el resultado se pueda ampliar sin verse en píxeles, siempre que sea un dibujo, un logotipo o una imagen de pocos colores.',
      },
      {
        q: '¿Qué opción elijo para un logotipo?',
        a: 'Empieza por «Logotipo o icono». Si el logotipo es de un solo color sobre fondo liso, prueba «Blanco y negro», que suele dar un trazado más limpio.',
      },
      {
        q: '¿Por qué sale un fondo blanco en el SVG?',
        a: 'El JPG no admite transparencia, así que el fondo forma parte de la imagen y, en los modos «Logotipo o icono» e «Ilustración con más detalle», se vectoriza como una forma más. Si eliges «Blanco y negro», el fondo claro se descarta y el SVG queda con fondo transparente.',
      },
      {
        q: '¿Puedo vectorizar una firma de una foto o un escaneo?',
        a: 'Sí. Elige «Blanco y negro»: la herramienta compensa el tono del papel y las sombras, separa la tinta y devuelve solo el trazo en negro con fondo transparente, listo para ponerlo sobre cualquier documento. Funciona mejor con una foto nítida y con buena luz.',
      },
      {
        q: '¿Se sube mi imagen a un servidor?',
        a: 'No. Todo ocurre en tu navegador y la imagen no sale de tu dispositivo. Puedes convertir hasta 10 archivos de 50 MB cada uno.',
      },
    ],
    related: ['png-a-svg', 'svg-a-jpg', 'jpg-a-png'],
  },
];

// ---------------------------------------------------------------------------
// Convertidores secundarios: funcionan igual que los demás, pero con contenido
// breve y noindex hasta que el dominio tenga autoridad para sostenerlos.
// ---------------------------------------------------------------------------

const secondary: { from: FormatId; to: FormatId; note?: string }[] = [
  { from: 'bmp', to: 'jpg' },
  { from: 'bmp', to: 'png' },
  { from: 'bmp', to: 'tiff' },
  { from: 'gif', to: 'png', note: 'Primer fotograma' },
  { from: 'gif', to: 'jpg', note: 'Primer fotograma' },
  { from: 'gif', to: 'webp', note: 'Primer fotograma' },
  { from: 'gif', to: 'bmp', note: 'Primer fotograma' },
  { from: 'jpg', to: 'avif' },
  { from: 'png', to: 'avif' },
  { from: 'webp', to: 'avif' },
  { from: 'avif', to: 'webp' },
  { from: 'jpg', to: 'gif' },
  { from: 'png', to: 'gif' },
  { from: 'jpg', to: 'tiff' },
  { from: 'png', to: 'tiff' },
  { from: 'tiff', to: 'jpg' },
  { from: 'tiff', to: 'png' },
  { from: 'tiff', to: 'webp' },
  { from: 'svg', to: 'webp' },
  { from: 'svg', to: 'ico', note: 'Varios tamaños en un mismo archivo' },
];

const LABELS: Record<FormatId, string> = {
  jpg: 'JPG',
  png: 'PNG',
  webp: 'WebP',
  avif: 'AVIF',
  gif: 'GIF',
  bmp: 'BMP',
  tiff: 'TIFF',
  svg: 'SVG',
  ico: 'ICO',
};

for (const { from, to, note } of secondary) {
  const a = LABELS[from];
  const b = LABELS[to];

  converters.push({
    slug: `${from}-a-${to}`,
    from,
    to,
    priority: false,
    note,
    title: `Convertir ${a} a ${b} online gratis`,
    h1: `Convertir ${a} a ${b}`,
    description: `Convierte ${a} a ${b} en tu navegador, sin subir archivos y sin límite de usos.`,
    intro: `Pasa tus archivos ${a} al formato ${b} directamente en el navegador.`,
    body: [
      {
        heading: `De ${a} a ${b} en tu dispositivo`,
        text: `${PRIVACY} Arrastra hasta 10 imágenes de 50 MB cada una y descárgalas una a una o todas juntas en un .zip.${
          note ? ` De los archivos ${a} animados se toma el primer fotograma.` : ''
        }`,
      },
    ],
    related: [],
  });
}

export const prioritySlugs = converters.filter((c) => c.priority).map((c) => c.slug);

export function getConverter(slug: string): Converter | undefined {
  return converters.find((c) => c.slug === slug);
}
