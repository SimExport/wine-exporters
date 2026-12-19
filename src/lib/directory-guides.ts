import { supabase } from "@/integrations/supabase/client";
import { DIRECTORY_GUIDES_EMBED_ID, type PublicDirectoryCompany } from "@/lib/directory-countries";
import { SITE_URL } from "@/lib/seo-articles";
import { GUIDE_FIELDS, parsePublishedDirectoryGuides, type DirectoryCountryGuide } from "@/lib/directory-guides-core";

export * from "@/lib/directory-guides-core";

/** Anonymous SELECT: RLS and these explicit filters expose only currently published editorial rows. */
export async function fetchPublishedDirectoryGuides(): Promise<DirectoryCountryGuide[]> {
  const { data, error } = await supabase
    .from("directory_country_guides")
    .select(GUIDE_FIELDS)
    .eq("status", "published")
    .not("published_at", "is", null)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(12);
  if (error) throw error;
  return parsePublishedDirectoryGuides(data);
}

export function readEmbeddedDirectoryGuides(): DirectoryCountryGuide[] | null {
  const fromServer = (globalThis as { __PUBLIC_DIRECTORY_GUIDES__?: unknown }).__PUBLIC_DIRECTORY_GUIDES__;
  if (Array.isArray(fromServer)) return parsePublishedDirectoryGuides(fromServer);
  const doc = (globalThis as { document?: { getElementById: (id: string) => { textContent: string | null } | null } }).document;
  const content = doc?.getElementById(DIRECTORY_GUIDES_EMBED_ID)?.textContent;
  if (!content) return null;
  try {
    return parsePublishedDirectoryGuides(JSON.parse(content));
  } catch {
    return null;
  }
}


export function buildDirectoryGuideJsonLd({ guide, path, countryName, homeLabel, directoryLabel, companies }: {
  guide: DirectoryCountryGuide;
  path: string;
  countryName: string;
  homeLabel: string;
  directoryLabel: string;
  companies: Array<Pick<PublicDirectoryCompany, "name"> & { path: string }>;
}) {
  const url = `${SITE_URL}${path}`;
  const jsonLd: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: guide.h1,
      description: guide.metaDescription || guide.intro,
      inLanguage: guide.language,
      datePublished: guide.publishedAt,
      url,
      about: { "@type": "Country", name: countryName },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: homeLabel, item: SITE_URL },
        { "@type": "ListItem", position: 2, name: directoryLabel, item: `${SITE_URL}/annuaire.html` },
        { "@type": "ListItem", position: 3, name: countryName, item: url },
      ],
    },
  ];
  if (guide.faq.length) {
    jsonLd.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: guide.faq.map(item => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    });
  }
  if (companies.length) {
    jsonLd.push({
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: companies.map((company, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: company.name,
        url: `${SITE_URL}${company.path}`,
      })),
    });
  }
  return jsonLd;
}
