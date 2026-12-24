/**
 * Domaines affichés sur la page d'accueil. Données publiques, sans React ni i18n.
 *
 * `landingClients` : bandeau « Ils nous font confiance ». N'y ajouter qu'un domaine
 * qui a un compte sur la plateforme et qui accepte d'être cité.
 */

type Localized = { fr: string; en: string };

export type LandingClient = { name: string; region: Localized };

const same = (region: string): Localized => ({ fr: region, en: region });
const BURGUNDY: Localized = { fr: "Bourgogne", en: "Burgundy" };

export const landingClients: LandingClient[] = [
  { name: "Château de France", region: same("Pessac-Léognan") },
  { name: "Famille Petitjean", region: { fr: "Vallée du Rhône", en: "Rhône Valley" } },
  { name: "Maison Kieffer", region: same("Alsace") },
  { name: "Domaine de Saint-Cels", region: same("Saint-Chinian") },
  { name: "Potel-Aviron", region: same("Beaujolais") },
  { name: "Domaine Edmond Monnot", region: BURGUNDY },
  { name: "Champagne Cordeuil Père & Fille", region: same("Champagne") },
  { name: "Château La Grave", region: same("Minervois") },
  { name: "Domaine François Cartier", region: same("Touraine") },
  { name: "Domaine de Naisse", region: BURGUNDY },
  { name: "Domaine Huber & Bléger", region: same("Alsace") },
  { name: "Domaine Sibille", region: same("Minervois") },
  { name: "Domaine Giroud", region: BURGUNDY },
];

export type OpenedMarket = {
  domain: string;
  /** Codes ISO ; le nom du pays est traduit via landing.markets.countries. */
  countries: string[];
  /** Clé de landing.markets.notes, quand il y a un résultat à préciser. */
  note?: "firstCampaign" | "firstOrder" | "days63";
};

export const openedMarkets: OpenedMarket[] = [
  { domain: "Domaine Edmond Monnot", countries: ["se"], note: "days63" },
  { domain: "Château de France", countries: ["de"], note: "firstCampaign" },
  { domain: "Potel-Aviron", countries: ["nl", "ch", "pl"] },
  { domain: "Domaine de Saint-Cels", countries: ["nl"], note: "firstOrder" },
  { domain: "Famille Petitjean", countries: ["at", "us"] },
  { domain: "Maison Kieffer", countries: ["dk"] },
  { domain: "Domaine de Naisse", countries: ["fi"] },
  { domain: "Domaine François Cartier", countries: ["pl"] },
  { domain: "Champagne Cordeuil Père & Fille", countries: ["ee"] },
  { domain: "Domaine Sibille", countries: ["it"] },
];
