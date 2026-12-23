/**
 * Constructores de datos estructurados (schema.org) compartidos por todas las páginas.
 * Tocar la marca, el logo o el dominio aquí (o en config/site.ts) lo cambia en todo el sitio.
 */
import { SITE_NAME, SITE_DESCRIPTION, absoluteUrl } from '../config/site';

/** Tamaño real de /logo.png. */
const LOGO = { width: 270, height: 200 };

/** Identificador estable de la organización, para referenciarla desde otras páginas. */
export const ORG_ID = absoluteUrl('/#organization');

const logoObject = () => ({
  '@type': 'ImageObject',
  url: absoluteUrl('/logo.png'),
  width: LOGO.width,
  height: LOGO.height,
});

/** Organización completa (solo en la home). `sameAs` se añade cuando existan perfiles reales. */
export function organizationSchema(sameAs: string[] = []) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': ORG_ID,
    name: SITE_NAME,
    url: absoluteUrl('/'),
    description: SITE_DESCRIPTION,
    logo: logoObject(),
    image: absoluteUrl('/logo.png'),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

/** Referencia ligera a la organización para `publisher`. */
export const publisherRef = () => ({
  '@type': 'Organization',
  '@id': ORG_ID,
  name: SITE_NAME,
  url: absoluteUrl('/'),
  logo: logoObject(),
});

interface AppOptions {
  name: string;
  url: string;
  description: string;
  category: 'MultimediaApplication' | 'UtilitiesApplication';
  featureList: string[];
  browserRequirements?: string;
}

/** Herramienta web gratuita: `WebApplication` (subtipo de `SoftwareApplication`) con sus funciones. */
export function appSchema(o: AppOptions) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: o.name,
    url: o.url,
    description: o.description,
    applicationCategory: o.category,
    operatingSystem: 'Any',
    browserRequirements: o.browserRequirements ?? 'Requiere un navegador con WebAssembly',
    inLanguage: 'es',
    isAccessibleForFree: true,
    featureList: o.featureList,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    publisher: publisherRef(),
  };
}

/** Guía paso a paso (`HowTo`) a partir de los pasos que ya muestra la página. */
export function howToSchema(name: string, url: string, steps: { title: string; description: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name,
    url,
    inLanguage: 'es',
    step: steps.map((s, i) => ({
      '@type': 'HowToStep',
      position: i + 1,
      name: s.title,
      text: s.description,
      url: `${url}#paso-${i + 1}`,
    })),
  };
}
