# Cormier RMS — Plan de test

Données fictives uniquement. Chaque scénario devient un test e2e (`apps/backend/test/cormier-*.e2e-spec.ts`) ou une procédure manuelle (matériel).

| ID | Scénario | Phase | Type | Critère d'acceptation |
|---|---|---|---|---|
| T01 | Créer un client sans table et ouvrir une commande | 2 | e2e | Commande OPEN liée au client, tableId null |
| T02 | Deux serveurs ajoutent au même compte | 2 | e2e concurrence | Aucune perte ni duplication de ligne |
| T03 | Déplacer un client de la plage au restaurant | 2 | e2e | Zone changée, commandes conservées, historique |
| T04 | Compte ouvert plusieurs jours | 2 | e2e | Commande retrouvable et facturable J+2 |
| T05 | Paiement multi-modes | 3 | e2e | Somme = total, solde 0 |
| T06 | Paiement USD + HTG | 3 | e2e | Devise d'origine et taux figé stockés, total HTG exact |
| T07 | Paiement partiel | 3 | e2e | Solde dû correct |
| T08 | Split de facture | 3 | e2e | Somme des parts = total |
| T09 | Courtoisie JBS avec retrait de taxe | 3 | e2e | Permission requise, motif, audit, rapport taxes retirées |
| T10 | Crédit entreprise | 3 | e2e | Solde, plafond bloquant, relevé |
| T11 | Routage vers le bon centre | 4 | e2e | KOT sur la station du produit |
| T12 | Notification « prêt » au serveur | 4 | e2e socket | Événement reçu |
| T13 | Annulation avec approbation | 4 | e2e | Motif + approbateur + audit |
| T14 | Vente → déduction des ingrédients | 5 | e2e | Stock diminué selon recette |
| T15 | Recette avec conversion d'unités | 5 | unitaire | Quantités converties exactes |
| T16 | Sous-recette sans double consommation | 5 | e2e | Une seule déduction |
| T17 | Demande au store et réception | 5 | e2e | Workflow de statuts complet |
| T18 | Inventaire et écarts | 5 | e2e | Écarts quantité/valeur, validation |
| T19 | Achat → réception → coûts | 6 | e2e | Quantités et CMP corrects |
| T20 | Food cost réel vs théorique | 5 | e2e | Formules de CORMIER_REQUIREMENTS §10 |
| T21 | Caisse multidevise ouverture/fermeture | 3 | e2e | Écarts par devise, rapport Z |
| T22 | Permissions par rôle | 1 | e2e | Chaque rôle limité à ses droits |
| T23 | Synchronisation chambre ASI PMS | 7 | intégration | Bloqué (documentation) |
| T24 | Pas de doublon ASI PMS / QuickBooks | 7 | intégration | Renvoi idempotent |
| T25 | Coupure Internet | 9 | manuel | POS, KDS, stock continuent en local |
| T26 | Sauvegarde et restauration isolée | 9 | manuel | Restauration complète vérifiée |
| T27 | Impression Epson TM-U220 / Bixolon SRP-350 Plus III | 4 | manuel matériel | Ticket et tiroir OK |
| T28 | Rapports PDF, Excel, CSV | 8 | e2e | Fichiers valides et cohérents |

## Suites NodeDR existantes
63 fichiers e2e dans `apps/backend/test/`, activés par drapeau (`ORDER_FLOW_E2E=1`, `SPLIT_E2E=1`, `DUES_E2E=1`, …) avec `DATABASE_URL` et `JWT_SECRET`. À rejouer avant chaque fusion vers `main`.
