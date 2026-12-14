# Gmail phase 1 — pilote local (mise à jour du 14 décembre 2026)

Le développement passe directement par GitHub et Supabase. Aucune intervention Lovable, modification de production ou ressource payante créée.

## Livré sur la branche dédiée

- Connexion/déconnexion Gmail depuis Paramètres ; consentement limité à `gmail.send`, `openid` et email.
- OAuth serveur : state à usage unique et expiration 10 minutes, PKCE S256, nonce, cookie HttpOnly de liaison au navigateur, signature JWT Google/issuer/audience/expiration et identité vérifiés. Une déconnexion invalide les callbacks en cours.
- Chiffrement AES-GCM des refresh tokens et des données temporaires OAuth, avec contexte lié à l'utilisateur ou au flux ; access tokens uniquement en mémoire. Aucun token Google exposé au frontend.
- Deux Edge Functions distinctes du broker MCP et de Supabase Auth du site : `gmail-mailbox`, `gmail-oauth-callback`.
- Éditeur commun depuis les recommandations hebdomadaires et les fiches CRM. Reprise des textes existants, pas d'appel IA supplémentaire. Documents du domaine : trois pièces jointes au maximum, 10 Mio cumulés, propriétaire et chemin du bucket privé vérifiés.
- Journal d'envoi durable avec clé d'idempotence ; une tentative incertaine ne peut pas être renvoyée automatiquement. Après acceptation Gmail, finalisation transactionnelle du CRM, de `contacted_at`, des notes et du rappel facultatif à J+7. Un rappel existant est conservé.
- Une acceptation Google enregistrée mais non finalisée en CRM peut être réconciliée sans renvoyer le message. L'historique précise acceptation/incertitude/simulation, sans annoncer une délivrance.
- Simulation par défaut : zéro appel d'envoi Gmail, zéro modification de prospect. Mode réel limité strictement à `simon@exportvins.fr`, même si un importateur autorisé est sélectionné.
- Traductions FR/EN dédiées. Fonctions/écrans inactifs dans le build normal ; mode `gmail-pilot` distinct avec client Supabase local et session séparée. Le client de production généré reste inchangé. Le pilote bloque aussi les appels fetch externes hérités du reste de l'application.

## Validation effectuée

- 17 tests Node/PostgreSQL PGlite : rôles anon/authenticated refusés sur les secrets et RPCs, service_role autorisé, state expiré/rejoué/mauvais navigateur, chiffrement et isolation, pièces jointes hostiles, MIME Unicode/binaire, double tentative concurrente, réponse Google incertaine, panne d'enregistrement après acceptation, réconciliation sans renvoi, conteneur CRM manuel et recommandations.
- 1 parcours HTTP OAuth Deno avec faux serveur Google, sans permission réseau : PKCE, cookies, signature valide, mauvaise signature, nonce erroné, rejeu, redirections fixes et absence de jetons dans les réponses.
- `deno check` sur les deux Edge Functions, dépendances exactes et verrouillées.
- Vérification TypeScript frontend sans erreur.
- Builds Vite normal et `gmail-pilot` réussis. Le build normal utilise la résolution publique des dépendances car le verrou historique référence un registre Lovable ; la tentative de lecture publique des guides SEO durant le prérendu a échoué faute de réseau et son repli existant a produit les 42 pages. Le build Gmail ne lance pas ce prérendu ni la génération du MCP.
- 12 contrôles supplémentaires sur Supabase réellement démarré localement : GoTrue, PostgREST/PostgreSQL 17, Storage privé et Edge Runtime. Authentification, isolation entre comptes/documents/prospects, idempotence, recommandations publiées/non publiées, absence de suivi CRM en simulation et consommation du state OAuth lors d'un refus passent.
- Recette Chrome sur le frontend local : ouverture du CRM fictif, pièce jointe, rappel demandé, simulation, historique et réouverture après rechargement. Le reçu persiste et l'interface propose explicitement un nouveau message. Aucune note ni aucun rappel créé.
- Correction découverte par cette recette : le gateway local Supabase renvoie un CORS incompatible avec les cookies inter-origines. En mode `gmail-pilot` seulement, Vite relaie `/functions/v1/gmail-mailbox` vers le backend local ; le cookie HttpOnly reste sur 127.0.0.1 et atteint le callback au port 54321.
- Les tables métier de cette recette sont des fixtures minimales, pas une copie de la production et de tous ses triggers. Le parcours OAuth avec Google réel et l'envoi vers Simon restent à valider.

Commandes reproductibles :

```sh
npm ci --prefix scripts/gmail-phase1 --ignore-scripts
npm test --prefix scripts/gmail-phase1
deno check --frozen-lockfile --config supabase/functions/gmail-mailbox/deno.json supabase/functions/gmail-mailbox/index.ts supabase/functions/gmail-oauth-callback/index.ts
deno test --allow-env --frozen-lockfile --config supabase/functions/gmail-mailbox/deno.json supabase/functions/_shared/gmail/runtime_test.ts
```

## Conditions avant recette réelle

Une instance locale fonctionne désormais dans une machine Lima dédiée (2 CPU, 4 Gio RAM), avec Docker et uniquement les services Supabase utiles. Aucun service cloud payant créé. La machine ne monte que le répertoire local de recette ; aucun home, donnée ou secret de production copié. Aucun cron de production installé. Ne pas appliquer la migration sur `dmgafmigqfycyaopdviw` ni y installer les secrets : le runtime refuse les URL hébergées.

La fixture `scripts/gmail-phase1/local-fixture.sql` exige explicitement `SET wineexporters.gmail_fixture = 'local-only'`. Elle doit être appliquée uniquement sur une base locale vide, avant la migration Gmail. Le test vivant se lance avec :

```sh
node --experimental-transform-types scripts/gmail-phase1/local-stack-test.mjs /chemin/prive/local
```

Ce répertoire privé doit contenir `stack.json` (statut CLI local) et `gmail.env` en 0600. Le script impose l'URL locale et le mode simulation, crée des comptes et fichiers fictifs et conserve ses identifiants dans ce répertoire privé. Il termine en supprimant la connexion Gmail fictive. Il ne faut jamais remplacer ses clés par des clés hébergées.

1. **Réalisé en local.** Préparer une instance Supabase **locale** jetable sur `127.0.0.1:54321`, avec uniquement des comptes et des données fictives. Reconstituer les tables métier et leurs règles depuis les migrations/schema existants dans cet environnement, vérifier les triggers et désactiver tout cron/service d'envoi hérité. Aucun seed ou secret de production ne doit être copié. Appliquer ensuite uniquement la nouvelle migration Gmail sur cette base de recette.
2. **Réalisé en local.** Créer un faux compte de recette local dont l'email est celui de Simon et lui attribuer les droits payants locaux nécessaires. Ajouter un prospect fictif dont le destinataire est l'adresse de Simon et des documents de test. Utiliser uniquement les clés anon/service locales.
3. Simon a déclaré avoir remplacé le secret Cloud initial. Cette déclaration est enregistrée ; le nouveau secret n'a pas été lu ni installé pendant ce développement. Installer ce secret et une clé AES de 32 octets dans un fichier backend local privé (0600), à partir de `scripts/gmail-phase1/gmail-pilot.env.example`. Ne jamais les mettre dans des variables `VITE_*`, un argument de commande ou un fichier suivi.
4. **Démarré en simulation, secret Google encore absent.** Servir les fonctions **localement** avec le fichier d'environnement privé. Démarrer le frontend sur `http://127.0.0.1:8080` en mode `gmail-pilot`, avec `frontend.env.example` rempli de la clé anon locale seulement. Le callback Cloud déjà enregistré est `http://127.0.0.1:54321/functions/v1/gmail-oauth-callback`.
5. Connecter Gmail depuis les Paramètres ; Simon effectue le consentement Google. Tester d'abord la simulation depuis un lead fictif puis une recommandation locale publiée. Vérifier l'absence de modification CRM en simulation et le téléchargement des seuls documents autorisés.
6. Pour l'essai réel, passer le backend local à `GMAIL_SEND_MODE=send` puis cliquer explicitement sur Envoyer, vers Simon seulement. Vérifier manuellement dans Gmail et dans le CRM local. Le code ne lit pas la boîte pour confirmer la réception.
7. Tester également révocation/expiration Google, fermeture/rechargement de fenêtre, deux onglets, pièce jointe d'un autre compte, refus de consentement et panne après acceptation. Conserver `needs_review` tant que l'issue n'est pas vérifiée manuellement ; aucune relance automatique.

Les callbacks doivent rester locaux pour ce lot : le cookie SameSite=Lax lie le frontend et le callback sur le même hôte local. Un déploiement hébergé nécessitera une architecture de callback de même site ou une liaison équivalente revue, de nouvelles URL autorisées, les tests complets Supabase et une validation avant production. Les protections de pilote codées en dur doivent être remplacées par une politique de rollout revue, jamais simplement supprimées pour publier.

## Reprise

Le backend et le frontend locaux fonctionnent et la recette de simulation est passée. Le code est prêt à être revu, pas à être fusionné/déployé en production. Google demande une réauthentification de Simon avant de récupérer le secret remplacé. L'installation privée de ce secret, le consentement Google et l'essai réel vers Simon restent à faire. Outlook, SMTP et la lecture Gmail sont hors de ce lot.
