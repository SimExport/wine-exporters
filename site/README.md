# Site vitrine WineExporters (Astro)

Site marketing statique, en français, destiné à `wine-exporters.com` (l'app passera sur `app.wine-exporters.com`).
Rien n'est exécuté côté navigateur hormis les animations de `public/js/`.

## Commandes

```bash
npm install
npm run build     # génère dist/
npm run preview   # sert dist/ sur http://localhost:4321
```

## Données lues au build

- Articles : `seo_articles` publiés, en français, datés dans le passé → `/ressources` et `/ressources/<slug>`.
- Guides pays : `directory_country_guides` publiés, validés par `src/lib/directory-guides-core.ts` (partagé avec l'app).
- Annuaire : registre relu `scripts/public-directory.ts` uniquement → `/annuaire.html`, `/annuaire/<pays>.html`, `/annuaire/<pays>/<entreprise>.html`.

Une erreur de lecture Supabase fait échouer le build : l'hébergeur garde la version précédente.
Pour publier un nouvel article, il suffit de relancer un build (déclenchement manuel ou webhook).

## Variables

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `SITE_INDEXABLE` | absent | `true` uniquement sur le vrai domaine : retire le noindex, ouvre robots.txt, génère le sitemap. |
| `PUBLIC_SITE_URL` | `https://wine-exporters.com` | URL canonique. |
| `PUBLIC_APP_URL` | `https://wine-exporters.com` | Liens vers l'app (connexion, analyse de marché, démo). À passer à `https://app.wine-exporters.com` lors de la bascule. |
| `PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_ANON_KEY` | projet de prod | Lecture anonyme des contenus publiés. |

Derrière un proxy d'entreprise, Node ≥ 22.21 a besoin de `NODE_USE_ENV_PROXY=1` pour que `fetch` passe par `HTTPS_PROXY`.
