# Intégration du 29 décembre 2026

Cette branche reprend #9 et #10 sur la facturation du 24 décembre. Le document P1 décrit la première version. La table billing_accounts reste gérée par le suivi des échéances et des impayés. credit_subscription_state est réservée au calcul des droits. Les anciennes migrations du 9 décembre sont remplacées par celles du 29. Ne pas appliquer les deux versions.

## Avant activation

- Utiliser des objets Stripe de test et un projet Supabase de test pour la recette. Vérifier les renouvellements sans double attribution, les paiements différés, le prorata, la TVA, les remboursements et les invitations. Conserver les événements webhook existants et ajouter checkout.session.async_payment_succeeded et charge.refunded après déploiement du gestionnaire.
- Renseigner billing_eligibility à partir des abonnements Fondateur vérifiés. Tester séparément les abonnés à 149 € et les comptes agence. Vérifier la concordance du client Stripe avant tout changement.
- Tester les migrations dans l’ordre. Le passage annuel exige annual_flexible activé dans billing_private.phase2_settings. Confirmer les 12 campagnes et 12 recherches à la première facture payée et les 500 crédits contacts chaque mois avant ouverture. Conserver persistent_importer_unlocks désactivé tant que tous les parcours ne sont pas raccordés.
- Garder MONETIZATION_ENABLED, MONETIZATION_ALLOW_LIVE et VITE_MONETIZATION_ENABLED désactivés avant recette. Vérifier les secrets et la configuration serveur dans toutes les fonctions concernées. Aucun identifiant de test ne doit pointer vers le catalogue réel.
- En cas d’incident après lancement, bloquer les nouvelles ventes, préserver les droits et continuer à traiter paiements et remboursements déjà engagés.

## Références Stripe de production

Identifiants publics des objets préparés, hors clés privées. Les packs export nécessitent le registre partagé actif.

```
STRIPE_PRICE_EXPORT_1000=price_1Us0QhK7E7uiZKC0wdrt3nll
STRIPE_PRICE_EXPORT_500=price_1Us0QdK7E7uiZKC0SmPdCKcR
STRIPE_PRICE_EXPORT_100=price_1Us0QZK7E7uiZKC0e24QmUGU
STRIPE_PRICE_CAMPAIGN_10=price_1Us0QVK7E7uiZKC0LUQxi4XY
STRIPE_PRICE_CAMPAIGN_5=price_1Us0QRK7E7uiZKC0oqEheZUF
STRIPE_PRICE_CAMPAIGN_3=price_1Us0QNK7E7uiZKC0XMX2Z7rE
STRIPE_PRICE_CAMPAIGN_1=price_1Us0QKK7E7uiZKC0oI1l1pT1
STRIPE_PRICE_SEARCH_5=price_1Us0QGK7E7uiZKC08YahAztv
STRIPE_PRICE_SEARCH_3=price_1Us0QBK7E7uiZKC0vwapn4CQ
STRIPE_PRICE_SEARCH_1=price_1Us0Q4K7E7uiZKC0Nnwr64Oq
STRIPE_PRICE_FOUNDING_ANNUAL=price_1Us0PzK7E7uiZKC0jHdo81U8
STRIPE_PRICE_STANDARD_ANNUAL=price_1Us0PsK7E7uiZKC0GwRBjTKu
STRIPE_PRICE_FOUNDING_MONTHLY=price_1TI7IsK7E7uiZKC0vIcHojGh
STRIPE_PRICE_STANDARD_MONTHLY=price_1T17dgK7E7uiZKC0kOXpLP7Y
STRIPE_PORTAL_STANDARD=bpc_1Us0TKK7E7uiZKC0BMxl0z0M
STRIPE_PORTAL_FOUNDING=bpc_1Us0TOK7E7uiZKC07bvyn8Ti
```

## Exports et IA

Appliquer la troisième migration après les deux premières. La consultation, les filtres et le CRM restent gratuits. Tester la reprise des contacts MCP, les exports CSV et Excel et la lecture à solde nul. Les anciens exports par quantité ne permettent pas de reconstituer les identifiants. Lors du déploiement coordonné, activer persistent_importer_unlocks et VITE_IMPORTER_CREDITS_ENABLED avec la monétisation. Les anciens clients ouverts doivent être rechargés. Les lots sont débités uniquement après épuisement des crédits inclus. Conserver le registre actif après la première vente.
