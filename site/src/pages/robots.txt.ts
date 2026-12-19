import type { APIRoute } from 'astro';
import { SITE_URL } from '../lib/links';

// Tant que SITE_INDEXABLE n'est pas activé (adresse de test), aucun robot n'explore le site.
export const GET: APIRoute = () => new Response(
  import.meta.env.SITE_INDEXABLE === true
    ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap-index.xml\n`
    : 'User-agent: *\nDisallow: /\n',
  { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
);
