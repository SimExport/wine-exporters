# Gmail V1 dans WineExporters

La branche `feat/gmail-send-phase1` ajoute Gmail à l'application existante. Il n'y a plus de build ou client Supabase spécifique au pilote, de session locale distincte, ni de blocage codé en dur sur Simon. Le client généré du site reste inchangé. GitHub et Supabase sont prioritaires ; aucun travail Lovable nécessaire pour ce lot.

## Parcours utilisateur

1. Dans Paramètres, connecter une boîte Gmail/Google Workspace et accepter l'envoi uniquement.
2. Depuis une fiche CRM ou une recommandation hebdomadaire, reprendre le texte existant, choisir l'une des adresses connues du prospect et joindre jusqu'à trois documents du domaine (10 Mo cumulés).
3. Cliquer sur Envoyer. Après acceptation Gmail, enregistrer le message dans le CRM et, si demandé, un rappel à J+7 sans remplacer un rappel existant. Une recommandation est marquée contactée et rejoint le CRM existant.

La boîte connectée peut différer de l'adresse de connexion WineExporters. Les contrôles utilisent toujours l'identifiant du compte connecté et ses droits payants existants. Les documents et les prospects d'un autre domaine restent refusés. Aucun accès de lecture Gmail, campagne de masse, relance automatique ou nouveau service IA n'est ajouté.

## Intégration

- Deux Edge Functions : `gmail-mailbox` (session WineExporters vérifiée avec `getUser`) et `gmail-oauth-callback` (state/PKCE/nonce/identité Google vérifiés). Leurs contrôles applicatifs justifient `verify_jwt=false`, notamment pour le callback public. Les tables et RPC Gmail ne sont accessibles qu'au service backend.
- L'URL de callback est dérivée du projet Supabase. Pour WineExporters : `https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/gmail-oauth-callback`.
- Après le clic Connecter, le site fait un POST de navigation vers le callback avec les deux valeurs temporaires de liaison. Le serveur vérifie le flux, pose un cookie HttpOnly/Secure/SameSite=Lax en contexte de navigation principal puis redirige vers Google. Le retour Google arrive sur ce même hôte. Aucun cookie tiers ni proxy Vite nécessaire, aucun token Google dans le navigateur. Les paramètres de liaison ne sont pas placés dans l'URL de départ.
- Les permissions sont exactement `gmail.send`, `openid`, `userinfo.email`. Les jetons de renouvellement sont chiffrés avec AES-GCM ; les jetons d'accès restent en mémoire serveur. Le retour dans Paramètres contient seulement un résultat fixe.
- Le journal d'envoi réserve chaque tentative avant l'appel Gmail. Une réponse incertaine reste bloquée pour vérification manuelle ; aucun renvoi automatique. Si Gmail a accepté le message mais que le CRM n'est pas finalisé, la finalisation peut être reprise sans renvoi.

## Configuration et activation restantes

Code préparé sur la branche ; aucune mutation du Supabase de production ni fusion/déploiement effectué pendant ce lot. Le schéma métier et ses triggers ont été inspectés en lecture seule : conteneur de campagnes manuelles, droits payants, documents, recommandations, notes et rappels existants sont réutilisés. Aucun nouveau système de CRM à installer.

La mise en service utilise seulement le déploiement habituel du site et de Supabase :

1. Ajouter le callback HTTPS ci-dessus au client OAuth web Google existant. Garder OAuth externe en Testing avec Simon seul pour la première vérification ; l'ouverture aux clients demande ensuite le passage Google approprié, sans ajouter de scopes de lecture.
2. Simon doit désactiver l'ancien secret exposé et conserver le remplacement. Lors de la dernière inspection, les deux anciens secrets étaient encore actifs et le JSON disponible correspondait à l'ancien : ne pas le réutiliser. Les secrets existants ne sont plus récupérables dans la console Google.
3. Appliquer la migration `supabase/migrations/20261212155008_gmail_send_pilot.sql` (nom historique, tables/RPC de la V1), déployer les deux fonctions et installer leurs secrets backend à partir de `scripts/gmail-phase1/gmail.env.example`. Pas de secret dans GitHub ou `VITE_*`.
4. Activer `GMAIL_ENABLED=true`, `GMAIL_FRONTEND_ORIGIN=https://wine-exporters.com`, le client/secret Google et une clé AES de 32 octets conservée stable. Le mode normal est `send` ; `simulate` est disponible pour vérifier le parcours sans envoi. `GMAIL_TEST_RECIPIENT=simon@exportvins.fr` est une restriction serveur facultative pour la vérification initiale ; elle n'est pas codée en dur dans la V1.
5. Déployer le frontend normal. La section Gmail est dans Paramètres ; elle indique son indisponibilité tant que le backend n'est pas activé. Terminer le consentement Google puis vérifier un envoi volontaire vers Simon. Si une simulation est souhaitée avant cet essai, utiliser temporairement `GMAIL_SEND_MODE=simulate`. Après validation, retirer `GMAIL_TEST_RECIPIENT` pour permettre les destinataires autorisés du CRM. Cette restriction ne redirige jamais un message vers une autre adresse.

Les modifications et consentements Google nécessaires, l'installation du secret et la mise en service sont encore à effectuer. Le parcours réel n'est pas présenté comme validé. L'instruction initiale de ne pas modifier la production reste respectée ; ce document prépare le changement à activer.

## Vérification

- 13 tests Node/PostgreSQL PGlite : configuration hébergée, permissions minimales, chiffrement et isolation, pièces jointes/MIME, accès aux RPC, state, concurrence/idempotence, réponse incertaine, finalisation CRM/recommandations/rappels, destinataire CRM et restriction de recette facultative.
- 1 parcours HTTP OAuth Deno avec faux Google, sans accès réseau : URL hébergée réelle, navigation POST et cookie Secure, deux utilisateurs WineExporters, boîte Google différente de l'identité du site, PKCE/signature/nonce, refus d'origine et droits payants, rejeu, absence de jetons dans les réponses.
- Vérification Deno des deux fonctions, TypeScript frontend et compilation du frontend normal.
- Ces tests ne remplacent pas le consentement Google et un envoi réel. Les tables du test PostgreSQL sont des fixtures minimales ; les triggers de production ont été inspectés, pas exécutés en production.

```sh
npm ci --prefix scripts/gmail-phase1 --ignore-scripts
npm test --prefix scripts/gmail-phase1
deno check --frozen-lockfile --config supabase/functions/gmail-mailbox/deno.json supabase/functions/gmail-mailbox/index.ts supabase/functions/gmail-oauth-callback/index.ts
deno test --allow-env --frozen-lockfile --config supabase/functions/gmail-mailbox/deno.json supabase/functions/_shared/gmail/runtime_test.ts
```

Outlook et SMTP viendront ensuite.
