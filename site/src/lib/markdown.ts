/**
 * Rendu Markdown des contenus éditoriaux (articles, guides), au build.
 * Mêmes règles que l'app (src/components/resources/ArticleContent.tsx) :
 * pas de HTML brut, h1 rétrogradé en h2, liens externes dans un nouvel onglet,
 * jetons [[CTA_ANALYSE_MARCHE]] / [[CTA_DEMO]] remplacés par un bloc d'appel à l'action.
 */
import { Marked, type Tokens } from 'marked';
import { APP_URL, LINKS } from './links';

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Ancre lisible et stable (accents conservés, comme dans la maquette). */
export const anchor = (text: string) => text
  .toLowerCase()
  .replace(/<[^>]+>/g, '')
  .replace(/&[a-z]+;|&#\d+;/g, '')
  .replace(/[^\p{L}\p{N}\s-]/gu, '')
  .trim()
  .replace(/\s+/g, '-');

// Chemins servis par le site vitrine ; tout autre chemin relatif appartient à l'app.
const SITE_PATHS = ['/ressources', '/annuaire', '/comment-ca-marche', '/demandes-acheteurs', '/temoignages',
  '/base-acheteurs', '/importateurs-de-la-semaine', '/campagnes', '/crm-export'];
export function resolveHref(href: string) {
  if (href.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(href)) return href;
  if (!href.startsWith('/')) return href;
  // L'annuaire garde ses URL canoniques en .html (les articles citent parfois la forme courte).
  const dir = href.match(/^(\/annuaire(?:\/[a-z0-9-]+){0,2})(\/?)([?#].*)?$/);
  if (dir) return `${dir[1]}.html${dir[3] ?? ''}`;
  if (href === '/' || SITE_PATHS.some(path => href === path || href.startsWith(`${path}/`) || href.startsWith(`${path}.`))) return href;
  return `${APP_URL}${href}`;
}

export interface Heading { id: string; text: string }

function createParser(headings: Heading[]) {
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      html({ text }: Tokens.HTML | Tokens.Tag) { return escapeHtml(text); },
      heading({ tokens, depth }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens);
        const level = Math.min(Math.max(depth, 2), 4);
        if (level === 2) {
          const plain = inner.replace(/<[^>]+>/g, '');
          let id = anchor(plain) || `section-${headings.length + 1}`;
          while (headings.some(h => h.id === id)) id = `${id}-2`;
          headings.push({ id, text: plain });
          return `<h2 id="${escapeHtml(id)}">${inner}</h2>\n`;
        }
        return `<h${level}>${inner}</h${level}>\n`;
      },
      link({ href, title, tokens }: Tokens.Link) {
        const inner = this.parser.parseInline(tokens);
        const target = resolveHref(href);
        const external = /^https?:/i.test(target) && !target.startsWith(APP_URL);
        const attrs = [`href="${escapeHtml(target)}"`];
        if (title) attrs.push(`title="${escapeHtml(title)}"`);
        if (external) attrs.push('target="_blank" rel="noopener noreferrer"');
        return `<a ${attrs.join(' ')}>${inner}</a>`;
      },
      image({ href, title, text }: Tokens.Image) {
        if (!/^https:/i.test(href)) return escapeHtml(text);
        return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${title ? ` title="${escapeHtml(title)}"` : ''} loading="lazy">`;
      },
    },
  });
  return marked;
}

const CTA_TOKEN = /\[\[(CTA_ANALYSE_MARCHE|CTA_DEMO)\]\]/g;

export function ctaBlock(variant: 'market_analysis' | 'demo') {
  // Textes repris des traductions de l'app (seoArticles.cta).
  if (variant === 'market_analysis') {
    return `<aside class="art-cta"><p class="art-cta-t">Vous cherchez des importateurs pour vos vins ?</p>`
      + `<p>WineExporters vous aide à identifier les marchés et les importateurs les plus pertinents pour votre domaine.</p>`
      + `<div class="art-cta-a"><a class="btn btn-gold" href="${LINKS.marketAnalysis}">Analyser mon marché <span aria-hidden="true">→</span></a>`
      + `<a class="art-cta-l" href="${LINKS.demoRequest}">Demander une démo</a></div></aside>`;
  }
  return `<aside class="art-cta"><p class="art-cta-t">Passez de l'identification à la prospection</p>`
    + `<p>Découvrez comment WineExporters vous aide à contacter les importateurs et suivre vos opportunités au même endroit.</p>`
    + `<div class="art-cta-a"><a class="btn btn-gold" href="${LINKS.demoRequest}">Demander une démo <span aria-hidden="true">→</span></a></div></aside>`;
}

export function renderMarkdown(content: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = [];
  const parser = createParser(headings);
  // Le H1 initial répète le titre déjà affiché dans l'en-tête de page : on ne le rend pas.
  const parts = content.replace(/^\s*#\s+[^\n]+\n/, '').split(CTA_TOKEN);
  let html = '';
  parts.forEach((part, index) => {
    if (index % 2 === 1) html += ctaBlock(part === 'CTA_DEMO' ? 'demo' : 'market_analysis');
    else if (part.trim()) html += parser.parse(part, { async: false }) as string;
  });
  return { html, headings };
}
