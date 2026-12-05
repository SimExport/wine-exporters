# WineExporters V2 — emails / checklist de publication

Statut : préparé pour revue, non déployé. Aucun email envoyé ni programmé. Ne pas fusionner/déployer avant validation de la DA et de la recette email.

## Resend
L'automatisation active ONB-Users-WineExporters conserve ses étapes, délais, déclencheur et modèles publiés. Six nouvelles variantes V2 ont été créées en brouillons :

| Ancien alias | Nouveau alias | Brouillon |
|---|---|---|
| welcome-email-1 | we-v2-welcome-email-1 | https://resend.com/templates/6679521f-3506-4610-99d1-fba882541001 |
| complete-profile | we-v2-complete-profile | https://resend.com/templates/25d34aad-66c6-4c63-b217-8cdb6d609dd2 |
| importer-search | we-v2-importer-search | https://resend.com/templates/ea81a79c-309b-45da-9520-600fd81db14e |
| export-campaign | we-v2-export-campaign | https://resend.com/templates/ca8a1b09-4df5-482e-8f06-02b0d74a8312 |
| crm-introduction | we-v2-crm-introduction | https://resend.com/templates/30b9e781-941b-4e0f-8ee5-ea0a61d7d36a |
| user-feedback | we-v2-user-feedback | https://resend.com/templates/eaff4f27-018b-4bd6-8b1a-61b8ff9f6473 |

Base des futurs broadcasts FR/EN : https://resend.com/templates/5dc984ab-f67e-4e2a-9c63-aea332ce5ed7 (brouillon, à personnaliser, aucune programmation). Ne pas réutiliser les anciens broadcasts sans appliquer la V2 ; ne pas modifier les campagnes envoyées.

Le logo PNG provient du dernier broadcast Resend WineExporters, avec alt text. Vérifier son affichage effectif dans Gmail/Outlook/Apple Mail ; l'URL externe n'a pas pu être vérifiée par le navigateur de recherche. Polices déclarées dans les styles inline : Inter pour le texte, Bricolage Grotesque pour les titres, Arial/Helvetica en repli. Les polices personnalisées ne sont pas garanties dans tous les clients. Pas de doré, violet ni de texte citron vert. CTA citron vert sur texte foncé.

Les contenus FR/EN, objets, expéditeurs, liens et désabonnement ont été conservés (ancienne variable de désabonnement corrigée en RESEND_UNSUBSCRIBE_URL). Certains textes historiques sur les volumes de contacts et les crédits nécessitent une revue éditoriale indépendante ; pas de changement des promesses commerciales dans ce lot.

## Code transactionnel
Branche isolée email-redesign-v2, non reliée à la prévisualisation Lovable. Modifications uniquement visuelles dans les templates et helpers GitHub existants. Aucun déploiement Supabase.
- _shared/email-brand.ts, _shared/we-email.ts, _shared/campaign-notify.ts
- notify-campaign-validated et notify-campaign-rejected bénéficient des helpers existants, ainsi que les consommateurs de ces helpers (à vérifier lors du déploiement)
- notify-sourcing-validated, notify-campaign-completed, notify-campaign-interested-contacts, notify-campaign-report, notify-new-opportunities, notify-prospect-market-analysis
- send-daily-reminders, notify-campaign-submission, notify-sourcing-submission, send-support-ticket
- submit-brochure-request, send-interest-confirmation

## Reste à intégrer avant la mise en production
- Fonctions actives mais non retrouvées à leurs chemins GitHub sur la branche : we-opportunity-weekly (v3), weekly-importer-recommendations (v7) : HTML ancien dans le code déployé. Réconcilier la source exacte et appliquer le design, sans toucher à la sélection, aux règles d'envoi ni aux opt-out.
- weekly-workflows (v2) : orchestrateur / helper partagé à contrôler, ne pas modifier son fonctionnement.
- Supabase Auth : invitation, OTP, récupération, confirmation et changement d'adresse si activés. Les templates natifs ne sont pas dans les chemins GitHub consultés ; vérifier dans le dashboard Auth. Conserver les variables GoTemplate, notamment {{ .Token }} (codes saisis à la main), et les URL existantes.
- Factures Stripe et éventuels scénarios Make/Brevo de notifications plateforme à contrôler séparément. Ne pas rebrander les emails de prospection envoyés au nom des domaines viticoles.
- Vérifier le HTML et les liens (y compris désabonnement), les contenus et la version texte, la langue, les déclencheurs, les destinataires, les expéditeurs, le logo en images bloquées et les contrastes. Réaliser des tests contrôlés dans Gmail/Outlook/Apple Mail avant activation.
- Après validation : publier les six nouveaux modèles Resend, mettre à jour uniquement leurs références dans la séquence ONB (garder délais/objets/expéditeurs), déployer seulement les fonctions de notification validées, appliquer la charte aux templates natifs Auth, puis vérifier les logs. Ne pas déclencher ni rejouer l'automatisation à cette occasion.


## Complément — emails hebdomadaires et Auth

- Sources Supabase actives récupérées : we-opportunity-weekly v3 et weekly-importer-recommendations v7. HTML V2 appliqué sur la branche uniquement. Comparaison exacte hors blocs HTML et import graphique : aucune autre différence. Helper weekly-workflows.ts identique dans les trois bundles actifs (orchestrateur v2 inclus). Aucun changement de déclenchement, sélection, éligibilité, désabonnement, destinataires, sujet, texte brut, déduplication ou expéditeur.
- Les modèles natifs Auth actifs ne sont pas accessibles via les outils connectés. Les fichiers suivants sont donc des **candidats**, non une copie vérifiée des modèles en production : supabase/templates/invite.html, magic_link.html, recovery.html, confirmation.html, email_change.html, reauthentication.html.
- Les trois flux confirmés par le code (invitation, OTP d'activation, récupération) conservent le code {{ .Token }} visible et un bouton {{ .RedirectTo }} sans jeton dans le lien. Le helper auth-code.ts confirme expressément l'absence de ConfirmationURL pour invitation/OTP. Les deux modèles de confirmation et changement d'adresse utilisent le mécanisme standard ConfirmationURL ; valider avec les modèles actifs avant remplacement. Réauthentification : Token uniquement.
- Les six candidats sont bilingues FR/EN par défaut et n'incluent aucun désabonnement marketing (messages de sécurité). Conserver les objets, SMTP, délais et réglages actuels lors de l'activation. Ne pas modifier config.toml pour forcer un déploiement.
- Avant publication : sauvegarder les contenus natifs et sujets actuels depuis https://supabase.com/dashboard/project/dmgafmigqfycyaopdviw/auth/templates ; comparer les variables et les URL ; confirmer quels modèles/notifications de sécurité sont effectivement activés. Coller seulement le HTML correspondant après validation. Conserver les anciennes versions des fonctions et les références Resend pour retour arrière. Tester avec un compte contrôlé, vérifier saisie manuelle, expiration, réémission, liens inertes, récupération et rendu du logo dans Gmail/Outlook. Ne déclencher ni rejouer aucun batch hebdomadaire pour la recette.
- Tests ajoutés : email-auth-weekly.test.ts et deno check des deux fonctions ; aucune invocation des fonctions ni envoi.
