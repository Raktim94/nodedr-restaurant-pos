# Cormier RMS — Changelog

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Le changelog NodeDR reste dans `docs/CHANGELOG-*.md`.

## [Non publié]
### Ajouté
- 28/11/2026 — `CLAUDE.md` et documentation `docs/cormier/` (exigences, gap analysis, roadmap, intégrations, plan de test, déploiement, état, base de données, API, décisions, guide, sécurité).
- Décisions D-001 à D-005.
- Branches `main` et `develop` créées depuis NodeDR `77ed261`.

### Déploiement
- 29/11/2026 — Surcharge `docker-compose.cormier.yml` (images `cormier-rms-*` construites localement, updater NodeDR désactivé), scripts `deploy/cormier/` (sauvegarde chiffrée locale + Contabo, test de restauration, mise à jour du staging, Caddyfile), guide `GUIDE_INSTALLATION.md`.
