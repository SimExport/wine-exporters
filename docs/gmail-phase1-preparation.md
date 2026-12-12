# Gmail — phase 1 : préparation initiale

> Historique de cadrage. État de développement et recette à jour : [gmail-phase1-implementation.md](./gmail-phase1-implementation.md). Simon a depuis déclaré avoir remplacé le secret initial ; le remplacement n’a pas été installé côté backend.

## État effectif
Branche : `feat/gmail-send-phase1`, issue de main `304b43292bf31ede3a94a520a7ae94baae721a8a`.
Ce dossier prépare l'intégration ; aucun connecteur exécutable ni migration n'est livré à ce stade.
Aucun déploiement Supabase, secret installé sur le backend, changement Auth du site, écriture métier ou envoi.
Google Cloud : projet WineExporters créé (`wineexporters`, numéro `1073603990563`, organisation exportvins.fr), Gmail API activée. Application externe, statut Testing, seul testeur simon@exportvins.fr. Scopes enregistrés : gmail.send, openid, userinfo.email.
Client Web « WineExporters Gmail — test local » créé et activé, avec une seule redirection locale, sans origine JavaScript. Le JSON téléchargé a été contrôlé hors ligne et son accès local restreint au propriétaire (0600).
**Blocage credentials : le secret initial a été affiché par la sortie automatique du navigateur lors d'une reprise après expiration de l'outil. Il doit être désactivé et remplacé avant tout usage. Aucun token de boîte n'a été obtenu, aucun secret n'est commité.**

## Vérifications réalisées
- Conversation de cadrage relue.
- `src/integrations/supabase/client.ts` et `supabase/config.toml` pointent vers `dmgafmigqfycyaopdviw`. Projet actif, nommé historiquement « ExportVins ».
- Schémas et politiques existants consultés en lecture seule : `weekly_importer_recommendations`, `leads`, `campaigns`, `documents`.
- WeeklyImporterRecommendations possède déjà un éditeur subject/body, mailto et une action manuelle contacted. Ne pas considérer mailto comme preuve d'envoi.
- Le serveur weekly-importer-recommendations est absent du dépôt : NE PAS le redéployer depuis cette branche.
- CRM : propriété des leads via campaigns.user_id, pas simplement created_by. Réutiliser le conteneur privé « Prospects manuels » et la déduplication buyer_contact_id/email.
- Documents : documents.user_id ; envoi à partir d'identifiants autorisés uniquement.
- Rappels : leads.remind_at/remind_note, notification existante send-daily-reminders. Ne pas appeler ce job pendant les essais.
- Le broker wineexporters-oauth-broker appartient au MCP ; conserver son fonctionnement séparé.

## Configuration Google réalisée et limites
1. Identifier un projet WineExporters existant, vérifier propriétaires et usages avant modification. Sinon créer un projet dédié WineExporters, sans activer de facturation.
2. Activer Gmail API.
3. Application externe, statut Testing, nom WineExporters. Support/contact technique : adresse de Simon vérifiée dans la console. Ajouter uniquement Simon comme utilisateur test au démarrage.
4. Scopes exacts : `https://www.googleapis.com/auth/gmail.send`, `openid`, `https://www.googleapis.com/auth/userinfo.email`. Pas de profil complet, lecture Gmail, metadata, compose, modify, mail.google.com, délégation de domaine ou compte de service.
5. Client de type Web, dédié à la recette. Ne pas réutiliser le client Auth du site ou celui du MCP. L'interface redirige vers le backend, sans Google JS SDK ; aucune origine JavaScript nécessaire pour ce flux.
6. Secret client uniquement dans un coffre / secret backend de recette. Jamais de VITE_*, navigateur, chat, logs, commit ou fichier suivi. Tokens chiffrés côté serveur avec clé distincte, jamais dans la session Auth frontend.

## Redirections préparées
Décision d'architecture : callback de connexion messagerie dédié ; ne pas utiliser `/auth/v1/callback` de Supabase Auth pour ce flux.
- Recette locale candidate : `http://127.0.0.1:54321/functions/v1/gmail-oauth-callback`. Enregistrée dans le client Google ; le callback applicatif n'est pas encore implémenté ni démarré. Aucun flux OAuth réel ne doit être lancé à ce stade.
- Recette hébergée : `https://<REF_SUPABASE_RECETTE>.supabase.co/functions/v1/gmail-oauth-callback`. Remplacer après création/identification d'un environnement isolé. Ne jamais enregistrer le placeholder.
- Adresse future de production déduite du projet inspecté : `https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/gmail-oauth-callback`. Documentée seulement, NE PAS enregistrer dans le client de test ni déployer ici.
- Retour frontend fixe vers `/settings` sur l'origine de recette explicitement autorisée. Ni token ni code OAuth dans le retour frontend. Aucun redirect arbitraire fourni par le navigateur.

## Contrat d'implémentation
- start : JWT utilisateur vérifié côté serveur, droit d'accès produit vérifié ; state aléatoire à usage unique et expiration courte lié à user_id, client, callback et origine de retour ; PKCE S256 et nonce OIDC.
- callback : consommation atomique de state avant échange ; refuser absent/expiré/rejoué ; échange serveur, validation cryptographique OIDC (issuer, audience, exp, nonce, sub, email_verified), scopes accordés vérifiés. Refuser toute connexion nécessitant une permission Gmail de lecture.
- Stockage privé des credentials, aucune lecture par anon/authenticated. Exposer uniquement un statut et l'adresse connectée au propriétaire. Disconnect : révoquer chez Google, supprimer les accès locaux ; traiter invalid_grant et reconnexion.
- send : acte explicite de l'utilisateur, pas d'automatisation de prospection. Authentifier puis résoudre le destinataire depuis une source autorisée (lead propriétaire, recommandation publiée/éligible, RPC importateur existante), jamais une adresse libre utilisée pour contourner les droits.
- Pièces jointes : vérifier documents.user_id et objet Storage correspondant ; bucket/chemin autorisés, tailles et MIME limités ; pas de téléchargement d'URL arbitraire depuis file_url (SSRF).
- Envoyer MIME via users.messages.send uniquement, from = identité validée, en-têtes protégés contre CRLF. Aucun endpoint messages.list/get ou users.getProfile.
- Claim atomique par user + clé d'idempotence et empreinte du contenu avant appel. États pending/sending/sent/failed/needs_review. Un timeout après transmission est ambigu : aucune répétition automatique. Gmail ne fournit pas ici une garantie générale d'exactly-once.
- Après acceptation Gmail, transaction de finalisation idempotente : journal fournisseur, CRM, contacted_at, rappel choisi. Si la finalisation échoue, réconcilier la base sans renvoyer le message. Une réponse HTTP réussie indique acceptation, pas délivrance.
- Réutiliser les champs subject/body existants sans nouvel appel IA. Garder Brevo et Resend existants. UI Gmail dans Settings et compositeur partagé FR/EN, fonctionnalité désactivée par défaut.

## Recette à exécuter (pas encore exécutée)
Contrôles exécutés le 12 décembre :
- `node --test scripts/gmail-phase1/preflight.test.mjs` : 5 tests réussis, avec refus des scopes de lecture, des redirections de production, des endpoints étrangers et des configurations autorisant l'envoi.
- `node scripts/gmail-phase1/preflight.mjs <fichier-client-local>` : format Web, projet/client, endpoints et unique callback local conformes. Secret chargé en mémoire pour contrôle de présence uniquement, sans affichage ni échange OAuth.
Ces vérifications hors ligne ne testent ni consentement réel, ni stockage chiffré, ni envoi Gmail, ni intégration CRM. `send_enabled: false` décrit la préparation, ce n'est pas encore un garde serveur déployé. Les tests fonctionnels ci-dessous restent à réaliser.
1. Local/recette : faux comptes et contacts de test, aucune copie des données importateurs réelles. Connexion impossible à la production depuis la configuration de recette.
2. Tests OAuth : state invalide, expiré et rejoué ; nonce/audience invalides ; refus consentement ; scope absent ; token expiré/révoqué ; autre utilisateur interdit.
3. Tests accès : lead/document d'un autre compte, recommandation non publiée, droits expirés, URL pièce jointe hostile et dépassement taille.
4. Tests envoi simulé : double clic/concurrence, panne avant appel, timeout après appel, Gmail accepte puis base échoue ; vérifier zéro doublon et aucun marquage CRM avant acceptation.
5. Vérifier FR/EN et absence de credentials dans bundle/logs. Liste serveur fermée de destinataires de test : Simon seulement, jamais importer librement les destinataires réels.
6. Puis consentement Google par Simon et essai réel vers sa propre boîte uniquement ; aucune lecture des messages et aucun envoi à un importateur.

## Prochain point de reprise
Simon doit désactiver le secret initial exposé et créer un nouveau secret dans la console (intervention manuelle nécessaire pour modifier un identifiant d'authentification). Télécharger le nouveau JSON et le conserver confidentiel, sans le coller dans le chat.
Ensuite implémenter le callback sécurisé et le stockage chiffré dans un environnement local/recette isolé. Le frontend reste relié à la production en main : ne pas lancer sa recette authentifiée sans rendre sa configuration Supabase isolable.
La préparation est livrée sur branche ; aucun connecteur exécutable ni test réel d'envoi n'est encore livré.

## Références officielles consultées
- https://developers.google.com/workspace/gmail/api/auth/scopes
- https://developers.google.com/identity/protocols/oauth2/web-server
- https://supabase.com/docs/guides/functions/secrets
- https://supabase.com/changelog.md
