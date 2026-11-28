# Cormier RMS — Gap Analysis

Référence : NodeDR OrderRestro, commit `77ed261` (v1.47.0-3, 27/11/2026).
Méthode : lecture du schéma Prisma (`apps/backend/prisma/schema.prisma`, 132 modèles), des modules NestJS et de la documentation `docs/`. « AVAILABLE » = code présent ; validation fonctionnelle par tests e2e encore à faire.

Statuts : AVAILABLE · CONFIGURATION REQUIRED · MODIFICATION REQUIRED · NEW DEVELOPMENT · NOT VERIFIED · BLOCKED.

## Constats structurants
- `Order.tableId` est optionnel et `Order.customerId` existe : le POS centré client est une **modification**, pas une réécriture.
- `Order.orderNumber` = `AAAAMMJJ-NNN`, unique par branche : un compte multi-jours est possible techniquement, comportement UI à vérifier.
- `Restaurant.currency` (une devise, défaut INR) ; `Payment` sans devise.
- `enum PaymentMethod` : CASH, CARD, UPI, WALLET, BANK_TRANSFER, GIFT_CARD, STORE_CREDIT, OTHER.
- `Customer` : nom, téléphone, email, adresse, allergies, notes, `walletBalance` ; ni type, ni chambre, ni pièce d'identité, ni plafond.
- `Floor` regroupe des `Table` ; pas de notion de zone sur la commande.
- `CashClosing` unique par `[branchId, businessDate]`.
- `KotStatus` : NEW, ACCEPTED, PREPARING, READY, SERVED, CANCELLED, REJECTED.
- i18n web : en, fr, es, pt.

## Tableau
| # | Exigence | Statut | Constat / action |
|---|---|---|---|
| G-01 | Commande sans table | CONFIGURATION REQUIRED | tableId optionnel ; vérifier le parcours UI DINE_IN sans table |
| G-02 | Zones Plage/Terrasse/Restaurant/Bar/Chambre | MODIFICATION REQUIRED | Ajouter une zone sur la commande ; changement de zone historisé |
| G-03 | Types clients, chambre, pièce d'identité | NEW DEVELOPMENT | Champs Customer + masquage + permission données personnelles |
| G-04 | Comptes multi-jours, multi-serveurs | NOT VERIFIED | Tests TEST 02 / TEST 04 |
| G-05 | Split, fusion, paiements partiels | AVAILABLE | `/split`, `/merge`, `allowPartial` (docs/SPLIT-BILLING.md) |
| G-06 | MonCash, NatCash, chèque | MODIFICATION REQUIRED | Étendre PaymentMethod |
| G-07 | Multidevise HTG/USD | NEW DEVELOPMENT | Devise + taux figé par paiement (D-003) |
| G-08 | Crédits perso/entreprise/chambre/JBS/prépayé | NEW DEVELOPMENT | Comptes avec plafond, échéance, relevé ; base possible : docs/CUSTOMER-DUES.md |
| G-09 | TCA | CONFIGURATION REQUIRED | Régime fiscal CUSTOM |
| G-10 | Service charge 5 %, multi-taxes, retrait sous permission | NEW DEVELOPMENT | D-004 |
| G-11 | Caisses multiples, fonds par devise, X/Z | MODIFICATION REQUIRED | CashClosing unique par branche/jour |
| G-12 | KDS New→Served | AVAILABLE | KotStatus |
| G-13 | Routage par centre | AVAILABLE | Une station par produit ; multi-stations à vérifier |
| G-14 | Impression ESC/POS USB/réseau | AVAILABLE | Epson TM-U220 / Bixolon : NOT VERIFIED |
| G-15 | Emplacements, transferts, lots | AVAILABLE | StockLocation, StockBatch, StockTransfer |
| G-16 | Demandes internes avec approbation | NEW DEVELOPMENT | Transferts sans workflow de statut |
| G-17 | Recettes, sous-recettes, production | AVAILABLE | ProductRecipe, Preparation, ProductionRun |
| G-18 | Food cost réel par département | NOT VERIFIED | |
| G-19 | Achats complets, budgets | AVAILABLE | docs/PROCUREMENT.md |
| G-20 | Rôles, 2FA, audit, multi-établissement | AVAILABLE | Créer les 10 profils Cormier ; permission `tax.exempt` |
| G-21 | Sauvegardes, offline, mobile | AVAILABLE | Chiffrement + copie Contabo à valider |
| G-22 | Créole haïtien | MODIFICATION REQUIRED | Ajouter la locale `ht` |
| G-23 | ASI PMS | BLOCKED | Version et documentation API à obtenir |
| G-24 | QuickBooks | BLOCKED | Online ou Desktop à confirmer ; base : docs/ACCOUNTING-EXPORT.md |
| G-25 | WhatsApp | NEW DEVELOPMENT | API WhatsApp Business officielle |
| G-26 | Menu QR, site web | AVAILABLE | Integration API (`/api/v1/integrations`) ; traduction ht à ajouter |

## Risques
- Multidevise : impacte paiements, caisses, rapports, comptabilité — chantier le plus large (XL).
- Divergence avec l'upstream : isoler les ajouts Cormier (modules dédiés, migrations nommées `cormier_*`) pour faciliter les fusions.
- Intégrations tierces sans documentation.
- Matériel d'impression ancien (TM-U220 matricielle).
