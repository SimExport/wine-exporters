import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

const site = process.env.PUBLIC_SITE_URL || 'https://wine-exporters.com';
// Tant que le site n'est pas mis en ligne sur le vrai domaine, il reste hors index.
const indexable = process.env.SITE_INDEXABLE === 'true';

export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: indexable ? [sitemap()] : [],
  vite: { define: { 'import.meta.env.SITE_INDEXABLE': JSON.stringify(indexable) } },
});
