# Cormier RMS — État d'avancement

Mis à jour : 28/11/2026 · Référence upstream : `77ed261` (NodeDR v1.47.0-3)

## Synthèse
- Phase 0 (analyse) : terminée, hors tests backend et e2e.
- Phase 1 : prête à démarrer ; l'instance de dev doit tourner sur un poste avec accès à `binaries.prisma.sh` et Docker Hub.

## Tests
| Suite | Date | Environnement | Résultat |
|---|---|---|---|
| Frontend `apps/web` | 28/11/2026 | Cloud Claude | **104/104** (après build de `packages/types`) |
| Backend unitaires (jest) | 28/11/2026 | Cloud Claude | Non concluant : 395/418, 42 suites en échec — client Prisma non généré (`binaries.prisma.sh` bloqué par le proxy) |
| Backend e2e (63 fichiers) | — | — | Non exécutés : migrations impossibles sans moteur Prisma |
| Matériel (T27) | — | — | Non exécutés |

## Fonctionnalités
| ID | Module | Description | Priorité | Statut | Dépendances | Date | Tests | Résultat | Prochaine action |
|---|---|---|---|---|---|---|---|---|---|
| F-000 | Projet | Documentation Cormier + gap analysis | Haute | COMPLETED | — | 28/11/2026 | — | — | Revue Ricardo |
| F-001 | Foundation | Instance Docker dev + données fictives | Haute | BLOCKED | Accès réseau Prisma/Docker Hub | 28/11/2026 | T22 | — | Lancer sur poste local ou ouvrir l'accès réseau |
| F-002 | Foundation | 10 rôles Cormier + permission `tax.exempt` | Haute | NOT STARTED | F-001 | — | T22 | — | — |
| F-003 | Foundation | Locale créole `ht` | Moyenne | NOT STARTED | — | — | — | — | — |
| F-010 | Customer POS | Commande sans table | Haute | IN ANALYSIS | F-001 | 28/11/2026 | T01 | — | Vérifier parcours UI |
| F-011 | Customer POS | Zones + changement de zone | Haute | NOT STARTED | F-010 | — | T03 | — | — |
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
