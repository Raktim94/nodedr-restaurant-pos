# Cormier RMS

Système de gestion de restaurant de **Cormier Plage Resort** (Cap-Haïtien, Haïti) : POS centré sur le client (sans table obligatoire), cuisine et bar (KDS), caisse multidevise HTG/USD, stocks, recettes, achats et rapports.

Responsable du projet : Ricardo Emmanuel Michel.

## Organisation du dépôt

| Dossier / fichier | Contenu |
|---|---|
| `apps/web` | Application (Next.js). L'interface Cormier V15.7 est dans `apps/web/public/rms/` ; ses tests dans `apps/web/rms-tests/` |
| `apps/backend` | API (NestJS, Prisma, PostgreSQL). Modules Cormier : `src/modules/cormier-*`, `service-zones` |
| `packages/types` | Schémas partagés (zod) ; ajouts Cormier dans `src/cormier.ts` |
| `docs/cormier/` | **Documentation Cormier** : exigences, état d'avancement, décisions, API, base de données, guide d'installation |
| `docs/nodedr/` | Documentation d'origine NodeDR (conservée telle quelle) |
| `deploy/cormier/` + `docker-compose.cormier.yml` | Installation au serveur local Cormier, sauvegardes chiffrées vers Contabo, staging |
| `mobile/` | Application mobile (Capacitor), à adapter pour Cormier |
| `CLAUDE.md` | Règles de travail pour Claude Code |

## Démarrer

Voir `docs/cormier/GUIDE_INSTALLATION.md`. En bref :

```bash
pnpm install --frozen-lockfile
docker compose -f docker-compose.yml -f docker-compose.cormier.yml up --build
```

## Branches

- `master` : copie exacte de NodeDR (upstream), jamais modifiée à la main.
- `main` : version stable Cormier · `develop` : intégration · `feature/*`, `chore/*` : une PR par sujet vers `develop`.
- Les PR sont fusionnées par Ricardo.

## Origine et licence

Cormier RMS est un fork de **NodeDR OrderRestro** (<https://github.com/Raktim94/nodedr-restaurant-pos>), © Nodedr Infotech Private Limited et contributeurs — voir `COPYRIGHT`, `NOTICE`, `MAINTAINERS.md`, `CONTRIBUTING.md` et le README d'origine dans `docs/nodedr/README.md`.

Distribué sous **AGPL-3.0-only** (`LICENSE`). Les modifications Cormier restent sous la même licence. « Nodedr » et « OrderRestro » sont des marques de leurs titulaires (`TRADEMARK_POLICY.md`) ; Cormier RMS n'est pas une version officielle de NodeDR.
