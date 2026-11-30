# Cormier RMS — État d'avancement

Mis à jour : 29/11/2026 · Référence upstream : `77ed261` (NodeDR v1.47.0-3)

## Synthèse
- Phase 0 (analyse) : terminée ; tests backend et e2e exécutés le 29/11/2026.
- Phase 1 : environnement de développement opérationnel dans le cloud Claude (PostgreSQL 16 local, client Prisma généré sans moteur Rust — contournement limité au bac à sable, rien de modifié dans le dépôt). Docker reste à valider sur un poste local.
- Phase 2 : `feature/customer-pos` démarrée (zones de service, commande sans table côté backend).
- Interface : maquette V15.7 servie telle quelle (`feature/ui-v15`, PR #3) ; étape 1 (connexion réelle par poste + PIN) faite ; étape 2 faite (catalogue, clients, fiches, envoi/Hold/Lancer, KDS, encaissement HTG/USD, remise, exonération, facture) ; étape 3 à faire (void, transfert, partage, crédits, caisse). Les écrans au style NodeDR de la PR #1 seront remplacés.

## Tests
| Suite | Date | Environnement | Résultat |
|---|---|---|---|
| Frontend `apps/web` | 28/11/2026 | Cloud Claude | **104/104** (après build de `packages/types`) |
| Backend unitaires (jest) | 29/11/2026 | Cloud Claude | **694/694** ; 1 suite (`verifactu.integration`) non exécutable dans le bac à sable (client sans moteur Rust) |
| Backend e2e `cormier-service-zones` | 29/11/2026 | Cloud Claude, PostgreSQL 16 | **11/11** |
| Parcours écran (Chrome, `next dev` + API) | 29/11/2026 | Cloud Claude | Client + zone sans table → envoi cuisine → ajout à l'addition du client ; caissier redirigé vers les fiches ; paramètres des zones |
| Backend e2e non-régression (`orders-lifecycle`, `order-flow`, `tables-bulk`, `permissions`, `cross-tenant`) | 29/11/2026 | Cloud Claude | **69/69** |
| Backend e2e `sync-offline` | 29/11/2026 | Cloud Claude | 0/12 — échec identique sur `develop` sans modification Cormier (bac à sable) ; à exécuter sur poste local |
| Backend e2e `cormier-stations` | 29/11/2026 | Cloud Claude, PostgreSQL 16 | **7/7** |
| Backend e2e `cormier-billing` | 29/11/2026 | Cloud Claude, PostgreSQL 16 | **9/9** (TEST 05, 06, 07 ; D-004 ; doublons ; Hold) |
| Parcours encaissement (Chrome) | 29/11/2026 | Cloud Claude | Caissier : remise 10 %, 20 $ + HTG, rendu 100 HTG, facture F-RMS-2001 ; commande NodeDR payée |
| Backend e2e `cormier-pos` | 29/11/2026 | Cloud Claude, PostgreSQL 16 | **6/6** (sans doublon, TEST 02 concurrence, Hold, KDS, pièce masquée) |
| Backend e2e non-régression (`orders-lifecycle`, `order-flow`, `permissions`, zones) | 29/11/2026 | Cloud Claude | **52/52** + zones 11/11 |
| Parcours POS (Chrome, données Cormier de dev) | 29/11/2026 | Cloud Claude | Serveur : client → envoi cuisine/bar → Hold → Lancer ; chef : ticket accepté ; nouveau client ; rechargement |
| Maquette V15.7 (`test:rms`, dont pont de connexion) | 29/11/2026 | Cloud Claude | Tous réussis |
| Parcours connexion (Chrome) | 29/11/2026 | Cloud Claude | Poste non enregistré → admin → enregistrement → PIN → profils → mauvais PIN refusé → bon PIN → caissier ; rechargement garde la session ; verrouillage |
| Backend e2e cormier (billing, caisse, crédit, annulations, transferts, partage/courtoisie/avoir, pos, postes) | 30/11/2026 | Cloud Claude, PostgreSQL 16 | **38/38** |
| Maquette V15.7 ponts 1 à 7 (`test:rms`) | 30/11/2026 | Cloud Claude | Tous réussis |
| Backend e2e `cormier-stock` (TEST 14, idempotence, Hold, annulation, alertes, coûts) | 30/11/2026 | Cloud Claude, PostgreSQL 16 | **6/6** (cormier 44/44) |
| Parcours stock (Chrome) | 30/11/2026 | Cloud Claude | Serveur : Poulet grillé ×2 + Prestige ×3 → Bar 3 u déduits, Grill négatif avec alerte ; responsable store : Stock, Déductions, Mouvements, Fiches |
| Backend e2e store (TEST 17, 18, pertes, retour qualité) | 30/11/2026 | Cloud Claude, PostgreSQL 16 | **5/5** (cormier 49/49) |
| Parcours store (Chrome) | 30/11/2026 | Cloud Claude | Chef : DI riz Store → Grill ; responsable de salle : approbation, poisson renvoyé pour qualité « À vérifier », avis « Contrôler le lot » ; store : préparer, expédier ; chef : réception ; Mouvements avec les transferts |
| Backend e2e règles et production (TEST 15/16 sans double déduction) | 30/11/2026 | Cloud Claude, PostgreSQL 16 | **3/3** (cormier 52/52) |
| Parcours production (Chrome) | 30/11/2026 | Cloud Claude | Chef : lot PR-0001 de 3 L de sauce créole, intrants listés, coûts masqués ; fenêtre « Produire » |
| Backend e2e food cost (TEST 20 : vente, courtoisie, annulé après préparation, perte, comptage) | 30/11/2026 | Cloud Claude, PostgreSQL 16 | **1/1** (cormier 53/53) |
| Écran Food cost (Chrome) | 30/11/2026 | Cloud Claude | Direction : semaine vide (lundi), mois avec Grill, Bar et Cuisine principale ; écarts valorisés |
| Backend transformations (unitaires rendement/coût 4/4, e2e saisie-validation-rejet-réglages 3/3) | 30/11/2026 | Cloud Claude, PostgreSQL 16 | **réussis** (cormier 56/56) |
| Parcours transformation (Chrome) | 30/11/2026 | Cloud Claude | Chef : TR-0034 poisson 4 kg ; direction : validation, rendement 78,8 %, stocks brut et filets à jour |
| Backend e2e réceptions (TEST 19 : sans bon, écart de prix, bon partiel puis complet, facture en double) | 30/11/2026 | Cloud Claude, PostgreSQL 16 | **3/3** (cormier 59/59) |
| Parcours réception (Chrome) | 30/11/2026 | Cloud Claude | Store : contrôle du bon PO-0002 (5 kg de porc refusés), BR-0211 « Facture attendue », bon en réception partielle |
| Backend e2e achats (demande → approbation → cotations → bon ; bon sans cotation ; facture rapprochée et payée hors caisse ; écart de facture et facture en double) | 30/11/2026 | Cloud Claude, PostgreSQL 16 | **4/4** (cormier 63/63) ; unitaires 704/704 |
| Parcours achats (Chrome) | 30/11/2026 | Cloud Claude | Store : DA-0001 (bière 48 u, poulet 10 kg) ; Direction : approbation ; store : cotation, choix, BC-0001, réception BR-0213 ; comptable : facture rapprochée et payée (soldée), autre facture avec écart de 500 HTG payée en partie, dette fournisseur affichée |
| Matériel (T27) | — | — | Non exécutés |

## Fonctionnalités
| ID | Module | Description | Priorité | Statut | Dépendances | Date | Tests | Résultat | Prochaine action |
|---|---|---|---|---|---|---|---|---|---|
| F-000 | Projet | Documentation Cormier + gap analysis | Haute | COMPLETED | — | 28/11/2026 | — | — | Revue Ricardo |
| F-001 | Foundation | Instance dev + données fictives | Haute | IN TESTING | — | 29/11/2026 | T22 | Cloud : PostgreSQL + seed OK | Valider `docker compose` sur le poste de Ricardo |
| F-002 | Foundation | 10 rôles Cormier + permission `tax.exempt` | Haute | NOT STARTED | F-001 | — | T22 | — | — |
| F-003 | Foundation | Locale créole `ht` | Moyenne | NOT STARTED | — | — | — | — | — |
| F-010 | Customer POS | Commande sans table | Haute | IN TESTING | F-001 | 29/11/2026 | T01 | Backend e2e 11/11 ; écran POS vérifié dans Chrome | Essai de Ricardo en local, puis fusion PR #1 |
| F-011 | Customer POS | Zones + changement de zone | Haute | IN TESTING | F-010 | 29/11/2026 | T03 | Backend e2e ; écrans POS et Paramètres vérifiés | Essai de Ricardo |
| F-014 | Customer POS | Caisse : fiches ouvertes d'abord (D-012) | Haute | IN TESTING | F-010 | 29/11/2026 | — | Redirection caissier et fiche vérifiées dans Chrome | Essai de Ricardo |
| F-015 | UI V15.7 | Connexion réelle : poste enregistré + PIN (D-007) | Haute | IN TESTING | — | 29/11/2026 | T22 | e2e 7/7 ; parcours Chrome | Essai de Ricardo, puis étape 2 |
| F-016 | UI V15.7 | POS sur données réelles : catalogue, clients, fiches, tournées, KDS (D-013) | Haute | IN TESTING | F-015 | 29/11/2026 | T01, T02, T11 | e2e 6/6 ; parcours Chrome | Étape 2d : encaissement, remise, facture |
| F-020a | Billing | Encaissement HTG/USD, partiel, mixte, remise, exonération, facture (D-003, D-004, D-015) | Haute | IN TESTING | F-016 | 29/11/2026 | T05, T06, T07 | e2e 9/9 ; parcours Chrome | Essai Ricardo ; étape 3 (crédits, caisse, split) |
| F-030 | Caisse | Sessions HTG/USD, X/Z, écarts (D-017) | Haute | IN TESTING | F-020a | 30/11/2026 | T21 | e2e ; parcours Chrome | Essai Ricardo |
| F-031 | POS | Annulations approuvées, transferts entre clients (D-019) | Haute | IN TESTING | F-016 | 30/11/2026 | T13, T03 | e2e 8/8 ; parcours Chrome (void par PIN de Judith) | Essai Ricardo ; remboursement et partage de l'addition |
| F-012 | Customer POS | Types clients, chambre, pièce d'identité masquée | Haute | NOT STARTED | F-010 | — | T01 | — | — |
| F-013 | Customer POS | Comptes multi-jours / multi-serveurs | Haute | NOT STARTED | F-010 | — | T02, T04 | — | — |
| F-020 | Billing | Multidevise HTG/USD (D-003) | Haute | NOT STARTED | Phase 2 | — | T06, T21 | — | — |
| F-021 | Billing | MonCash, NatCash, chèque | Haute | NOT STARTED | — | — | T05 | — | — |
| F-022 | Billing | Comptes de crédit, JBS, prépayé (D-018) | Haute | IN TESTING | F-020a | 30/11/2026 | T09, T10 | e2e 6/6 ; parcours Chrome (ouverture de compte) | Essai Ricardo |
| F-023 | Billing | Service charge + retrait de taxes (D-004) | Haute | NOT STARTED | F-002 | — | T09 | — | — |
| F-070 | Intégrations | ASI PMS | Haute | BLOCKED | Version + doc API | — | T23, T24 | — | Obtenir la doc |
| F-071 | Intégrations | QuickBooks | Moyenne | BLOCKED | Online/Desktop | — | T24 | — | Confirmer la version |

## Décisions en attente
- [ ] ASI PMS : version + documentation API
- [ ] QuickBooks : Online ou Desktop
