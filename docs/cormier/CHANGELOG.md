# Cormier RMS — Changelog

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Le changelog NodeDR reste dans `docs/CHANGELOG-*.md`.

## [Non publié]
### Ajouté
- 29/11/2026 — **F-011 Zones de service** : modèle `ServiceZone` (par branche, ordre, actif/inactif), migration `20261129180000_cormier_service_zones`, API `/api/v1/service-zones` (liste, création, zones par défaut Plage/Terrasse/Restaurant/Bar/Chambre, modification, suppression ou désactivation si déjà utilisée), audit avant/après.
- 29/11/2026 — **F-010 Commande sans table (backend)** : `serviceZoneId` sur la commande (création et modification), changement de zone sans toucher aux lignes ni aux paiements, audit `order.zone_changed` (zone d'origine et de destination). Test e2e `cormier-service-zones` (TEST 01, TEST 03).
- Décisions D-006 à D-011 reportées depuis le projet.
- 28/11/2026 — `CLAUDE.md` et documentation `docs/cormier/` (exigences, gap analysis, roadmap, intégrations, plan de test, déploiement, état, base de données, API, décisions, guide, sécurité).
- Décisions D-001 à D-005.
- Branches `main` et `develop` créées depuis NodeDR `77ed261`.

### Déploiement
- 29/11/2026 — Surcharge `docker-compose.cormier.yml` (images `cormier-rms-*` construites localement, updater NodeDR désactivé), scripts `deploy/cormier/` (sauvegarde chiffrée locale + Contabo, test de restauration, mise à jour du staging, Caddyfile), guide `GUIDE_INSTALLATION.md`.
