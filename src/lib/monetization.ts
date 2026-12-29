// Presentation catalogue only. Checkout revalidates the server-owned price and eligibility.
export { PACKS } from '../../supabase/functions/_shared/monetization';
export type { CreditKind, PackId } from '../../supabase/functions/_shared/monetization';
const liveDomain = typeof window !== 'undefined' && ['wine-exporters.com','www.wine-exporters.com','wine-exporters.lovable.app'].includes(window.location.hostname);
export const monetizationEnabled = (import.meta.env.VITE_MONETIZATION_ENABLED ?? String(liveDomain)) === 'true';
export const sharedImporterCredits = monetizationEnabled && (import.meta.env.VITE_IMPORTER_CREDITS_ENABLED ?? String(liveDomain)) === 'true';
export const billingCopy = {
 fr: {
  importerUsage: 'Consulter les fiches sur WineExporters reste gratuit, même à zéro crédit. Seuls les exports et les contacts obtenus via l’IA consomment des crédits importateurs.',
  add: { campaign: 'Ajouter une campagne', search: 'Ajouter une recherche', export: 'Ajouter des crédits importateurs' },
  one: { campaign: 'campagne', search: 'recherche', export: 'crédit export et IA' }, tax: 'HT',
  title: 'Crédits supplémentaires', units: { campaign: 'campagnes', search: 'recherches', export: 'crédits export et IA' },
  terms: 'Paiement unique HT. Valables 12 mois avec un abonnement actif. Vos crédits inclus sont utilisés en premier. Sans recharge automatique.',
  included: 'Inclus ce mois-ci', annualIncluded: 'Inclus sur votre période annuelle', annualRenewal: 'Fin de la période annuelle', purchased: 'Achetés', renewal: 'Prochain renouvellement des crédits',
  monthly: 'Mensuel', annual: 'Annuel', annualTerms: 'Facturé en une fois, renouvelé chaque année. 12 campagnes et 12 recherches à utiliser sur l’année. 500 crédits importateurs chaque mois.',
  standard: '1 990 € HT/an · soit 165,83 €/mois · économie de 398 €',
  founding: '990 € HT/an · soit 82,50 €/mois · économie de 198 €',
  chooseAnnual: 'Choisir l’annuel', changeAnnual: 'Voir le passage à l’annuel',
  changeTerms: 'Stripe affiche le montant, le prorata et la prochaine échéance avant votre confirmation. Votre contrat actuel reste en place jusque-là.',
  error: 'Le paiement est indisponible. Réessayez plus tard.', processing: 'Paiement en cours de vérification. Les crédits apparaîtront après confirmation.',
  confirmed: 'Achat confirmé. Votre solde a été actualisé.', consumed: 'Utilisation', refunded: 'Remboursé',
  history: 'Achats et validité', expiry: 'Expiration', phaseTwo: 'Bientôt disponible',
 },
 en: {
  importerUsage: 'Viewing profiles on WineExporters is free, even with zero credits. Only exports and contacts retrieved via AI use importer credits.',
  add: { campaign: 'Add a campaign', search: 'Add a search', export: 'Add importer credits' },
  one: { campaign: 'campaign', search: 'search', export: 'export and AI credit' }, tax: 'excl. tax',
  title: 'Additional credits', units: { campaign: 'campaigns', search: 'searches', export: 'export and AI credits' },
  terms: 'One-time payment, excluding tax. Valid for 12 months with an active subscription. Included credits are used first. No automatic top-ups.',
  included: 'Included this month', annualIncluded: 'Included for your annual period', annualRenewal: 'Annual allowance period ends', purchased: 'Purchased', renewal: 'Next credit renewal',
  monthly: 'Monthly', annual: 'Annual', annualTerms: 'Billed upfront, renews yearly. Use 12 campaigns and 12 searches throughout the year. 500 importer credits renew monthly.',
  standard: '€1,990/year excl. tax · equivalent to €165.83/month · save €398',
  founding: '€990/year excl. tax · equivalent to €82.50/month · save €198',
  chooseAnnual: 'Choose annual billing', changeAnnual: 'Preview annual billing',
  changeTerms: 'Stripe shows the amount, proration and next renewal date before you confirm. Your current contract stays in place until then.',
  error: 'Payment is unavailable. Please try again later.', processing: 'Payment is being verified. Credits will appear after confirmation.',
  confirmed: 'Purchase confirmed. Your balance has been updated.', consumed: 'Usage', refunded: 'Refunded',
  history: 'Purchases and validity', expiry: 'Expires', phaseTwo: 'Coming soon',
 },
};
