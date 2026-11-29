# Cormier RMS — État d'avancement

Mis à jour : 29/11/2026 · Référence upstream : `77ed261` (NodeDR v1.47.0-3)

## Synthèse
- Phase 0 (analyse) : terminée ; tests backend et e2e exécutés le 29/11/2026.
- Phase 1 : environnement de développement opérationnel dans le cloud Claude (PostgreSQL 16 local, client Prisma généré sans moteur Rust — contournement limité au bac à sable, rien de modifié dans le dépôt). Docker reste à valider sur un poste local.
- Phase 2 : `feature/customer-pos` démarrée (zones de service, commande sans table côté backend).

## Tests
| Suite | Date | Environnement | Résultat |
|---|---|---|---|
| Frontend `apps/web` | 28/11/2026 | Cloud Claude | **104/104** (après build de `packages/types`) |
| Backend unitaires (jest) | 29/11/2026 | Cloud Claude | **694/694** ; 1 suite (`verifactu.integration`) non exécutable dans le bac à sable (client sans moteur Rust) |
| Backend e2e `cormier-service-zones` | 29/11/2026 | Cloud Claude, PostgreSQL 16 | **10/10** |
| Backend e2e non-régression (`orders-lifecycle`, `order-flow`, `tables-bulk`, `permissions`, `cross-tenant`) | 29/11/2026 | Cloud Claude | **69/69** |
| Backend e2e `sync-offline` | 29/11/2026 | Cloud Claude | 0/12 — échec identique sur `develop` sans modification Cormier (bac à sable) ; à exécuter sur poste local |
| Matériel (T27) | — | — | Non exécutés |

## Fonctionnalités
| ID | Module | Description | Priorité | Statut | Dépendances | Date | Tests | Résultat | Prochaine action |
|---|---|---|---|---|---|---|---|---|---|
| F-000 | Projet | Documentation Cormier + gap analysis | Haute | COMPLETED | — | 28/11/2026 | — | — | Revue Ricardo |
| F-001 | Foundation | Instance dev + données fictives | Haute | IN TESTING | — | 29/11/2026 | T22 | Cloud : PostgreSQL + seed OK | Valider `docker compose` sur le poste de Ricardo |
| F-002 | Foundation | 10 rôles Cormier + permission `tax.exempt` | Haute | NOT STARTED | F-001 | — | T22 | — | — |
| F-003 | Foundation | Locale créole `ht` | Moyenne | NOT STARTED | — | — | — | — | — |
| F-010 | Customer POS | Commande sans table | Haute | IN DEVELOPMENT | F-001 | 29/11/2026 | T01 | Backend OK (e2e) | Écran POS : parcours client + zone sans table |
| F-011 | Customer POS | Zones + changement de zone | Haute | IN DEVELOPMENT | F-010 | 29/11/2026 | T03 | Backend OK (e2e) | Écran POS + écran d'administration des zones |
| F-012 | Customer POS | Types clients, chambre, pièce d'identité masquée | Haute | NOT STARTED | F-010 | — | T01 | — | — |
| F-013 | Customer POS | Comptes multi-jours / multi-serveurs | Haute | NOT STARTED | F-010 | — | T02, T04 | — | — |
| F-020 | Billing | Multidevise HTG/USD (D-003) | Haute | NOT STARTED | Phase 2 | — | T06, T21 | — | — |
| F-021 | Billing | MonCash, NatCash, chèque | Haute | NOT STARTED | — | — | T05 | — | — |
| F-022 | Billing | Comptes de crédit, JBS, prépayé | Haute | NOT STARTED | F-012 | — | T09, T10 | — | — |
| F-023 | Billing | Service charge + retrait de taxes (D-004) | Haute | NOT STARTED | F-002 | — | T09 | — | — |
| F-070 | Intégrations | ASI PMS | Haute | BLOCKED | Version + doc API | — | T23, T24 | — | Obtenir la doc |
| F-071 | Intégrations | QuickBooks | Moyenne | BLOCKED | Online/Desktop | — | T24 | — | Confirmer la version |

## Décisions en attente
- [ ] ASI PMS : version + documentation API
- [ ] QuickBooks : Online ou Desktop
