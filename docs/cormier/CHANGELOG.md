# Cormier RMS — Changelog

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Le changelog NodeDR reste dans `docs/CHANGELOG-*.md`.

## [Non publié]
### Ajouté
- 30/11/2026 — **Étape 3b : comptes de crédit et prépayés** : ouverture et suspension (`credit.manage`), mise sur compte entreprise/personnel/JBS/employé avec plafond et blocage à 30 jours, compte prépayé (acompte puis consommation), encaissement des créances (espèces dans la caisse), relevé du serveur ; TCA JBS au cas par cas (D-018). Tests : e2e crédit 6/6 (`cormier-billing` 19/19), pont `test-live5`.
- 30/11/2026 — **Étape 3a : caisse** : ouverture/assignation (`cash.manage`), fonds et comptage HTG/USD, entrées/sorties et tiroir avec motif, rapport X, fermeture Z avec écart motivé et validé ; espèces refusées caisse fermée. Tests : e2e caisse 4/4 (dans `cormier-billing`, 13/13), pont `test-live4`.
- 29/11/2026 — **Versions** : workflow GitHub « Cormier release » (images sur tag `cormier-vX.Y.Z`), `docker-compose.release.yml`, script `deploy/cormier/cormier-version.sh` (installer avec sauvegarde préalable, revenir en arrière, export/import clé USB), guide section E (D-016).
- 29/11/2026 — **Interface V15.7, étape 2d : encaissement** : paiements HTG/USD au taux figé, mixtes et partiels, rendu en HTG, remise (plafond 20 % sans responsable), retrait TCA/service avec motif et justificatif (`tax.exempt`), changement de zone, facture `F-RMS-####` et clôture par le serveur (commande NodeDR payée, stock déduit une fois), taux USD historisé. Tests : e2e `cormier-billing` 9/9, pont `test-live3`.
- 29/11/2026 — **Interface V15.7, étape 2 (2a–2c) : POS sur données réelles** : catalogue, zones, clients, fiches ouvertes, tournées CMD (Envoyer, Hold, Lancer), tickets KDS et totaux (service 5 %, TCA 10 %) servis par l'API `cormier/pos` ; nouveau client enregistré au serveur ; jeu de données de développement `prisma:seed:cormier`. Tests : e2e `cormier-pos` 6/6, pont `test-live2`.
- 29/11/2026 — **Interface V15.7, étape 1 : connexion réelle** : postes enregistrés (`cormier_stations`, secret en cookie HttpOnly, seul le SHA-256 en base), profils du poste, PIN vérifié par le serveur, verrouillage ; administration du poste (enregistrement, codes PIN du personnel). Premier poste : ouvrir l'application, connexion administrateur, « Enregistrer ce poste », puis « Codes PIN du personnel ». Tests : e2e `cormier-stations` 7/7, maquette (`pnpm --filter web test:rms`).
- 29/11/2026 — **F-011 Zones de service** : modèle `ServiceZone` (par branche, ordre, actif/inactif), migration `20261129180000_cormier_service_zones`, API `/api/v1/service-zones` (liste, création, zones par défaut Plage/Terrasse/Restaurant/Bar/Chambre, modification, suppression ou désactivation si déjà utilisée), audit avant/après.
- 29/11/2026 — **F-010 Commande sans table (backend)** : `serviceZoneId` sur la commande (création et modification), changement de zone sans toucher aux lignes ni aux paiements, audit `order.zone_changed` (zone d'origine et de destination). Test e2e `cormier-service-zones` (TEST 01, TEST 03).
- Décisions D-006 à D-011 reportées depuis le projet.
- 29/11/2026 — **F-010/F-011 écran POS** : sur place, le POS demande **client + zone** (la table devient facultative, « Choisir une table » reste possible) ; ajout à l'addition ouverte du client ; changement de zone sur l'addition en cours ; paramètres → **Zones de service** (ajout, renommage, ordre, activation, suppression/désactivation, zones par défaut).
- 29/11/2026 — **Caisse centrée sur la fiche (D-012)** : page `/pos/fiches` (fiches ouvertes, recherche, détail des lignes, zone, « Ajouter des articles », remise et encaissement via le panneau existant) ; le profil Caissier y arrive directement, le menu s'ouvre sur demande (`/pos?menu=1`, `/pos?orderId=`). API : `GET /orders?customerId=`.
- 28/11/2026 — `CLAUDE.md` et documentation `docs/cormier/` (exigences, gap analysis, roadmap, intégrations, plan de test, déploiement, état, base de données, API, décisions, guide, sécurité).
- Décisions D-001 à D-005.
- Branches `main` et `develop` créées depuis NodeDR `77ed261`.

### Déploiement
- 29/11/2026 — Surcharge `docker-compose.cormier.yml` (images `cormier-rms-*` construites localement, updater NodeDR désactivé), scripts `deploy/cormier/` (sauvegarde chiffrée locale + Contabo, test de restauration, mise à jour du staging, Caddyfile), guide `GUIDE_INSTALLATION.md`.
