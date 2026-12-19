/**
 * Liens sortants du site vitrine vers l'application.
 * Tant que l'app reste sur wine-exporters.com, PUBLIC_APP_URL vaut ce domaine ;
 * au passage sur app.wine-exporters.com, seule cette variable change.
 */
export const SITE_URL = (import.meta.env.PUBLIC_SITE_URL ?? 'https://wine-exporters.com').replace(/\/$/, '');
export const APP_URL = (import.meta.env.PUBLIC_APP_URL ?? 'https://wine-exporters.com').replace(/\/$/, '');

/** Même lien de prise de rendez-vous que l'app (src/lib/seo-articles.ts). */
export const DEMO_CALENDAR_URL = 'https://calendar.app.google/rfx7N1bBhJcbwyJg9';

export const LINKS = {
  login: `${APP_URL}/auth`,
  marketAnalysis: `${APP_URL}/market-analysis`,
  demoRequest: `${APP_URL}/demande-demo`,
  demoCalendar: DEMO_CALENDAR_URL,
  publishRequest: `${APP_URL}/publier-opportunite`,
  directory: '/annuaire.html',
  resources: '/ressources',
} as const;
