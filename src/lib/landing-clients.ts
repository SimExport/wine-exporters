/**
 * Domaines affichés sur la page d'accueil. Données publiques, sans React ni i18n.
 *
 * `landingClients` : bandeau « Ils nous font confiance ». N'y ajouter qu'un domaine
 * qui a un compte sur la plateforme et qui accepte d'être cité (accord confirmé par
 * Simon le 24/12/2026 pour tous ceux de la liste).
 */

type Localized = { fr: string; en: string };

export type LandingClient = { name: string; region: Localized };

const same = (region: string): Localized => ({ fr: region, en: region });
const BURGUNDY: Localized = { fr: "Bourgogne", en: "Burgundy" };
const RHONE: Localized = { fr: "Vallée du Rhône", en: "Rhône Valley" };

export const landingClients: LandingClient[] = [
  { name: "Château de France", region: same("Pessac-Léognan") },
  { name: "Famille Petitjean", region: RHONE },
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
  { name: "Château de Gourgazaud", region: same("La Livinière") },
  { name: "Domaine Vincent Denis", region: same("Montlouis-sur-Loire") },
  { name: "Champagne Guy Dumangin", region: same("Champagne") },
  { name: "Clos La Coutale", region: same("Cahors") },
  { name: "Château Beynat", region: same("Bordeaux") },
  { name: "Domaine d'Éole", region: same("Provence") },
  { name: "Alexandre Burgaud", region: same("Beaujolais") },
  { name: "Mas Gabriel", region: same("Languedoc") },
  { name: "Château Tour Grand Faurie", region: same("Saint-Émilion") },
  { name: "Domaine Saint-Pierre", region: RHONE },
  { name: "Manoir de la Bellonnière", region: same("Chinon") },
  { name: "Domaine Vincent Spannagel", region: same("Alsace") },
  { name: "Château Paquette", region: same("Provence") },
  { name: "Vianello Wines", region: { fr: "Vénétie, Italie", en: "Veneto, Italy" } },
  { name: "Domaine de l'Échelette", region: BURGUNDY },
  { name: "Château Masburel", region: same("Bergerac") },
  { name: "Champagne Didier Langry", region: same("Champagne") },
  { name: "Domaine La Navicelle", region: same("Provence") },
  { name: "Château Amanieu d'Albret", region: same("Bordeaux") },
  { name: "Domaine du Père Léon", region: same("Ardèche") },
  { name: "Domaine Saint Antoine", region: same("Minervois") },
  { name: "Chai Berteaud Manceau", region: same("Vendée") },
  { name: "Château Roquefort", region: same("Bordeaux") },
  { name: "Domaine de Combet", region: same("Monbazillac") },
  { name: "Amavi Vinum", region: { fr: "Roumanie", en: "Romania" } },
  { name: "Domaine du Clos des Garands", region: same("Fleurie") },
  { name: "Serre des Vignes", region: RHONE },
  { name: "Vignobles Benito", region: same("Bordeaux") },
  { name: "Domaine Lanye-Barrac", region: same("Languedoc") },
  { name: "Champagne Yves Loison", region: same("Champagne") },
  { name: "Château de Rousselet", region: same("Bordeaux") },
  { name: "Cave Petra Viridis", region: same("Pierrevert") },
  { name: "Domaine Haut Ventenac", region: same("Bordeaux") },
  { name: "La Ligne d'Horizon", region: same("Languedoc") },
  { name: "Maupérier", region: same("Bordeaux") },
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
