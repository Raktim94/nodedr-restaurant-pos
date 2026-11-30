# Cormier RMS — Base de données

Schéma : `apps/backend/prisma/schema.prisma` (PostgreSQL 16, Prisma 6, 132 modèles NodeDR).

## Modèles NodeDR réutilisés
| Domaine | Modèles |
|---|---|
| Tenancy | Restaurant (`currency`), Branch |
| Salle | Floor, Table (optionnelle sur la commande) |
| Commandes | Order (`tableId?`, `customerId?`, `orderNumber` AAAAMMJJ-NNN unique par branche), OrderItem, Payment (`PaymentMethod`) |
| Clients | Customer (`walletBalance`), CustomerAddress, GiftCard, PointsLedger |
| Cuisine | KotTicket (`KotStatus`), stations |
| Stock | StockLocation, StockBatch, StockTransfer, ProductRecipe, Preparation, ProductionRun |
| Caisse | CashClosing (unique `branchId + businessDate`) |

## Extensions Cormier livrées
| Migration | Contenu |
|---|---|
| `20261129180000_cormier_service_zones` | Table `service_zones` (`branchId`, `name` unique par branche, `sortOrder`, `isActive`) ; colonne `orders.serviceZoneId` (FK `NO ACTION`, index). Une zone utilisée n'est jamais supprimée, seulement désactivée. L'historique des changements de zone est dans `audit_logs` (`order.zone_changed`) plutôt que dans une table `OrderZoneChange` dédiée (D-011). |
| `20261129200000_cormier_stations` | Table `cormier_stations` (établissement, nom, série unique par restaurant, modèle, emplacement, `tokenHash` SHA-256 unique, enregistré par/le, vu le, retiré par/le). Le secret du poste n'existe qu'en cookie HttpOnly (D-007). |
| `20261129210000_cormier_pos` | Tables `cormier_menu_meta`, `cormier_customer_profiles` (code unique par établissement, type, chambre, pièce chiffrée au repos, plafond), `cormier_rounds` (numéro CMD unique par établissement, Hold, lignes, clé d'idempotence unique). Aucune colonne ajoutée aux tables NodeDR (D-013). |
| `20261129230000_cormier_billing` | `cormier_order_billing` (remise, retrait TCA/service, pourboire, n° de facture unique par établissement, clôture), `cormier_payments` (mode, devise, montant d'origine, taux figé, équivalent HTG, clé d'idempotence unique), `cormier_exchange_rates` (historique des taux) (D-015). |
| `20261130010000_cormier_cash` | `cormier_cash_sessions` (une seule ouverte par caisse : index unique partiel), `cormier_cash_movements`, colonne `cormier_payments.cashSessionId` (D-017). |
| `20261130030000_cormier_credit` | `cormier_account_entries` (grand livre des comptes, clé d'idempotence unique) ; colonnes crédit sur `cormier_customer_profiles` (statut, conditions, responsable, ouvert par/le) ; `cormier_payments.accountId` (D-018). |
| `20261130190000_cormier_purchasing` | `cormier_purchase_request_meta` (DA-####, département, priorité, budget, motif de rejet), `cormier_quotation_meta` (délai, conditions), `cormier_purchase_order_meta` (`withoutQuote`), `cormier_invoice_matches` (une facture par réception, montant reçu, écart, rapprochée), `cormier_supplier_payment_meta` (mode, référence) ; clé d'idempotence unique sur chacune (D-027). Réutilise `purchase_requests`, `quotations`, `purchase_orders`, `supplier_invoices`, `supplier_payments` (NodeDR). |
| `20261130170000_cormier_receptions` | `cormier_supplier_meta` (catégorie, devise, conditions, délai, note) et `cormier_receptions` (BR-####, réception NodeDR liée, bon, n° de facture unique par fournisseur, lignes livré/refusé/accepté/prix/référence/lot/DLC, écarts de prix, statut) (D-026). NodeDR : `goodsReceiptSchema.locationId` ajouté, `applyGoodsReceipt` réutilisable dans une transaction. |
| `20261130150000_cormier_transformations` | `cormier_transformations` (fiche : brut, emplacement, sorties [article, rendement, clé de coût], tolérance, délai, dernier rendement) et `cormier_transformation_runs` (TR-####, quantités, motif, fiche figée, statut, plan validé : valeurs, coûts, rendements, perte) (D-025). |
| `20261130130000_cormier_production` | `cormier_production_lots` (PR-####, préparation, emplacement, quantité, coût total et unitaire, expiration, intrants). Les formules réutilisent `preparations` / `preparation_lines` (NodeDR) ; la règle de stock d'un plat réutilise `menu_items.inventoryTracking`, `recipe_ingredients`, `stockIngredientId` (D-023). |
| `20261130110000_cormier_store` | `cormier_stock_requests` (DI-####, article, source, destination, quantité, en transit, reçu, statut, intervenants), `cormier_waste` (pertes déclarées ou issues d'une annulation, `alreadyDeducted`), `cormier_stock_counts` (INV-####, emplacement, lignes théorique/compté/écart, approbateur) ; `cormier_voids` + `disposition`, `reviewStatus`, `reviewReason`, `reviewedById`, `reviewedAt` (D-022). Les transferts entre emplacements utilisent `location_transfers` (NodeDR). |
| `20261130090000_cormier_stock` | `cormier_stock_usage` : ingrédients pris par chaque ligne envoyée (tournée, commande, ligne, ingrédient, emplacement, quantité par unité, quantité, rendu, coût unitaire), unique par ligne et ingrédient (D-021). `StockMovement.locationId` est rempli pour les consommations Cormier. Données de démonstration : `prisma/cormier/stock.json` extrait de la maquette par `prisma/cormier/extract-stock.cjs`. |
| `20261130070000_cormier_refunds` | `cormier_comps` (une par ligne, prix d'origine, motif, approbateur) et `cormier_refunds` (avoir `AV-####` unique par branche, facture, montant, mode, caisse ou compte, clé d'idempotence, approbateur) (D-020). |
| `20261130050000_cormier_voids` | `cormier_approvals` (demandes à distance : action, cible hachée, statut, décideur) et `cormier_voids` (ligne, quantité, motif, statut cuisine, perte, demandeur, approbateur, mode) (D-019). |

Données de développement : `CORMIER_SEED_PASSWORD=… [CORMIER_SEED_PIN=…] pnpm --filter backend prisma:seed:cormier` (catalogue de la maquette, 7 clients fictifs, 10 profils ; refusé si `NODE_ENV=production`).

## Extensions Cormier prévues (à valider avant migration)
Conventions : migrations nommées `*_cormier_<sujet>`, ajouts plutôt que modifications de colonnes existantes, montants `Decimal(14,2)`, taux `Decimal(18,8)`.

- **Customer** : `customerType` (WALK_IN, HOTEL_GUEST, REGULAR, CORPORATE, PERSONAL_CREDIT, EMPLOYEE, VIP, JBS_COURTESY), `roomNumber`, `idDocumentType`, `idDocumentLast4` (jamais le numéro complet en clair hors champ chiffré), `externalPmsId`.
- ~~ServiceZone~~ : livré (voir ci-dessus).
- **ExchangeRate** : `fromCurrency`, `toCurrency`, `rate`, `effectiveAt`, `setBy`.
- **Payment** : `currency`, `amountOriginal`, `exchangeRate`, `amountBase` (HTG).
- **CreditAccount** : `type` (PERSONAL, CORPORATE, ROOM, JBS, PREPAID), `customerId`/`companyName`, `limit`, `balance`, `openedAt`, `dueAt`, `responsibleUserId`, `status` ; **CreditAccountEntry** (charge, paiement, ajustement).
- **TaxExemption** : `orderId`/`orderItemId`, `taxType` (TCA, SERVICE_CHARGE), `originalAmount`, `removedAmount`, `reason`, `comment`, `userId`, `approvedById`.
- **CashSession** : caisse, caissier, shift, fonds et comptages par devise (remplace l'unicité branche/jour pour Cormier).
- **InternalRequest** + lignes : workflow Draft → Received.

Le détail sera ajouté ici à chaque migration.
