/**
 * Données lues au moment du build, jamais dans le navigateur.
 *
 * - Articles : `seo_articles` publiés et datés dans le passé (lecture anonyme, comme l'app).
 * - Guides pays : `directory_country_guides`, validés par le même parseur « fail-closed » que l'app.
 * - Annuaire : uniquement le registre relu à la main de scripts/public-directory.ts,
 *   jamais les tables privées d'acheteurs.
 *
 * Toute erreur réseau fait échouer le build : l'hébergeur garde alors la version précédente
 * au lieu de publier un site amputé de ses articles.
 */
import { APPROVED_PUBLIC_COMPANIES, projectPublicDirectory } from '../../../scripts/public-directory';
import { DIRECTORY_COUNTRIES, type DirectoryCountry, type PublicDirectoryCompany } from '../../../src/lib/directory-countries';
import { GUIDE_FIELDS, parsePublishedDirectoryGuides, type DirectoryCountryGuide } from '../../../src/lib/directory-guides-core';

// Clé publique (anon) déjà embarquée dans l'app : src/integrations/supabase/client.ts.
const SUPABASE_URL = import.meta.env.PUBLIC_SUPABASE_URL ?? 'https://dmgafmigqfycyaopdviw.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.PUBLIC_SUPABASE_ANON_KEY
  ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRtZ2FmbWlncWZ5Y3lhb3Bkdml3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQzOTcwMjIsImV4cCI6MjA2OTk3MzAyMn0.345FkofdJmMeSonXdS7lfnplD408okZQdGF7iZJVqrI';

export interface FaqItem { question: string; answer: string }
export interface Article {
  id: string;
  title: string;
  seo_title: string | null;
  slug: string;
  language: string;
  content_type: string;
  excerpt: string | null;
  content: string;
  category: string | null;
  country: string | null;
  featured_image: string | null;
  og_image: string | null;
  author: string | null;
  published_at: string;
  updated_at: string;
  meta_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  is_featured: boolean;
  reading_time: number | null;
  cta_type: 'market_analysis' | 'demo' | 'both' | 'none' | null;
  related_article_ids: string[] | null;
  faq: FaqItem[] | null;
}

const ARTICLE_FIELDS = 'id,title,seo_title,slug,language,content_type,excerpt,content,category,country,featured_image,og_image,author,published_at,updated_at,meta_title,meta_description,canonical_url,is_featured,reading_time,cta_type,related_article_ids,faq';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function rest<T>(table: string, query: string): Promise<T[]> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Lecture ${table} impossible (HTTP ${response.status})`);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error(`Réponse inattendue pour ${table}`);
  return data as T[];
}

let articlesPromise: Promise<Article[]> | undefined;
/** Articles publiés en français, du plus récent au plus ancien (mise en avant d'abord). */
export function getArticles(): Promise<Article[]> {
  articlesPromise ??= (async () => {
    const now = new Date();
    const rows = await rest<Article>('seo_articles', new URLSearchParams({
      select: ARTICLE_FIELDS,
      status: 'eq.published',
      language: 'eq.fr',
      published_at: `lte.${now.toISOString()}`,
      order: 'is_featured.desc,published_at.desc',
      limit: '1000',
    }).toString());
    // Double contrôle côté build : slug propre, contenu présent, date passée.
    return rows.filter(row => SLUG.test(row.slug) && row.title?.trim() && row.content?.trim()
      && row.published_at && Date.parse(row.published_at) <= now.getTime());
  })();
  return articlesPromise;
}

let guidesPromise: Promise<DirectoryCountryGuide[]> | undefined;
export function getGuides(): Promise<DirectoryCountryGuide[]> {
  guidesPromise ??= (async () => {
    const rows = await rest<unknown>('directory_country_guides', new URLSearchParams({
      select: GUIDE_FIELDS,
      status: 'eq.published',
      published_at: `lte.${new Date().toISOString()}`,
      order: 'published_at.desc',
      limit: '12',
    }).toString());
    return parsePublishedDirectoryGuides(rows).filter(guide => guide.language === 'fr');
  })();
  return guidesPromise;
}

export const getCompanies = (): PublicDirectoryCompany[] => projectPublicDirectory(APPROVED_PUBLIC_COMPANIES);
export const COUNTRIES: readonly DirectoryCountry[] = DIRECTORY_COUNTRIES;
export type { DirectoryCountry, PublicDirectoryCompany, DirectoryCountryGuide };

export const articlePath = (slug: string) => `/ressources/${slug}`;

/** Articles liés : choix manuel, sinon même catégorie puis même pays (même règle que l'app). */
export function pickRelated(article: Article, all: Article[], max = 3): Article[] {
  const others = all.filter(a => a.id !== article.id);
  const manual = (article.related_article_ids ?? []).map(id => others.find(a => a.id === id)).filter((a): a is Article => Boolean(a));
  if (manual.length) return manual.slice(0, max);
  const score = (a: Article) => (a.category && a.category === article.category ? 2 : 0) + (a.country && a.country === article.country ? 1 : 0);
  return [...others].sort((a, b) => score(b) - score(a)).slice(0, max);
}

export function readingTime(article: Pick<Article, 'reading_time' | 'content'>) {
  if (article.reading_time && article.reading_time > 0) return article.reading_time;
  return Math.max(1, Math.round(article.content.trim().split(/\s+/).length / 220));
}

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }).format(new Date(iso));
