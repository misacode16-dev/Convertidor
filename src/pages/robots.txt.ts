import type { APIRoute } from 'astro';
import { absoluteUrl } from '../config/site';

/** Se genera para que el dominio del sitemap salga siempre de config/site.ts. */
export const GET: APIRoute = () =>
  new Response(
    `User-agent: *
Allow: /

Sitemap: ${absoluteUrl('/sitemap-index.xml')}
`,
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
