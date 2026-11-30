# Cormier RMS — API

## Existant NodeDR
- API REST NestJS sous `/api/v1`, authentification JWT (cookies), permissions par rôle.
- Integration API : `/api/v1/integrations` (clés `ordr_ext_…`, scopes, limites par minute) — voir `docs/integrations-api.md`.
- MCP : `/api/v1/mcp` (clés personnelles) — jamais dans un site web.
- Temps réel : Socket.IO (commandes, KDS).

## Endpoints Cormier livrés
| Méthode | Route | Permission | Rôle |
|---|---|---|---|
| GET | `/api/v1/service-zones?branchId=&all=1` | `orders.create` | Zones actives (`all=1` : inactives incluses) |
| POST | `/api/v1/service-zones?branchId=` | `tables.manage` | Créer une zone `{name, sortOrder?, isActive?}` (409 si nom déjà pris) |
| POST | `/api/v1/service-zones/defaults?branchId=` | `tables.manage` | Créer Plage, Terrasse, Restaurant, Bar, Chambre si la branche n'a aucune zone (idempotent) |
| PATCH | `/api/v1/service-zones/:id?branchId=` | `tables.manage` | Renommer, réordonner, activer/désactiver |
| DELETE | `/api/v1/service-zones/:id?branchId=` | `tables.manage` | Supprime une zone jamais utilisée ; sinon la désactive |
| POST | `/api/v1/orders` | `orders.create` | Accepte `serviceZoneId` ; `tableId` reste facultatif, y compris en `DINE_IN` |
| PATCH | `/api/v1/orders/:id` | `orders.edit` | Accepte `serviceZoneId` (ou `null`) : changement de zone audité `order.zone_changed` |

Les commandes renvoient `serviceZone` (`id`, `name`, …) dans la liste des commandes ouvertes, le détail, le reçu et l'historique.

### Postes et PIN (D-007)
| Méthode | Route | Accès | Rôle |
|---|---|---|---|
| GET | `/api/v1/cormier/stations/current` | Cookie du poste | Poste + personnel de l'établissement ayant un PIN ; 401 `STATION_NOT_ENROLLED`, 403 `STATION_REVOKED` |
| POST | `/api/v1/cormier/stations/pin-login` | Cookie du poste, 5/min | `{userId, pin}` → session ; audit `station.pin_login` / `station.pin_failed` |
| POST | `/api/v1/cormier/stations/enroll` | `users.manage` | `{branchId, name, serial, model?, location?}` → cookie `cormier_station` (HttpOnly) ; réenregistrement par série |
| GET | `/api/v1/cormier/stations` | `users.manage` | Liste des postes |
| POST | `/api/v1/cormier/stations/:id/revoke` | `users.manage` | Retire un poste |
| GET | `/api/v1/cormier/staff` | `users.manage` | Personnel avec `hasPin` (jamais l'empreinte) |
| POST/DELETE | `/api/v1/cormier/staff/:userId/pin` | `users.manage` | Définir/retirer le PIN d'un collègue (pas le sien) |
| POST | `/api/v1/cormier/me/pin` | Session, 5/min | `{currentPassword, pin}` |

### POS V15.7 (étape 2, D-013) — `?branchId=` obligatoire
| Méthode | Route | Accès | Rôle |
|---|---|---|---|
| GET | `/api/v1/cormier/pos/bootstrap` | Session | Catalogue, zones, clients (pièce masquée sans `customers.manage`), fiches ouvertes avec tournées et totaux serveur, tickets KDS, taux |
| POST | `/api/v1/cormier/pos/customers` | `orders.create` | Nouveau client + profil Cormier (code attribué) ; audit sans numéro de pièce |
| POST | `/api/v1/cormier/pos/customers/:id/rounds` | `orders.create` | Tournée `{clientRequestId, hold, zone?, items[{pid,q,note?}]}` ; même clé = pas de doublon ; sans Hold → lignes + tickets |
| POST | `/api/v1/cormier/pos/rounds/:id/launch` | `orders.create` | Lance un Hold (idempotent) |
| POST | `/api/v1/cormier/pos/tickets/:id/status` | `kds.manage` | `{status: Accepted|Preparing|Ready|Served}` via la machine d'états NodeDR |
| POST | `/api/v1/cormier/pos/customers/:id/payments` | `bills.print` | `{clientRequestId, tip, lines[{method, currency, amount, reference?}]}` → `{closed, invoiceNo, tt}` ; clôture au solde (D-015) |
| POST / DELETE | `/api/v1/cormier/pos/customers/:id/discount` | `discounts.apply` (> 20 % : `discounts.unlimited`) | `{type: pct|amt, value, reason}` |
| POST / DELETE | `/api/v1/cormier/pos/customers/:id/tax-exempt` | `tax.exempt` | `{tca, sc, reason, ref}` (D-004) |
| POST | `/api/v1/cormier/pos/customers/:id/zone` | `orders.edit` | `{zone}` ; audit `order.zone_changed` |
| POST | `/api/v1/cormier/pos/rates` | `settings.manage` | `{usd}` : nouveau taux, historisé |
| GET | `/api/v1/cormier/pos/cash` | `bills.print` | Rapport X : attendu HTG/USD, totaux par mode |
| POST | `/api/v1/cormier/pos/cash/open` | `cash.manage` | `{cashierId, floatHtg, floatUsd}` : ouvre ou réassigne |
| POST | `/api/v1/cormier/pos/cash/move` | `bills.print` + caissier assigné ou `cash.manage` | `{kind: in|out|nosale, currency?, amount?, reason}` |
| POST | `/api/v1/cormier/pos/accounts` | `credit.manage` | `{name, phone?, type, limit, terms, responsible, taxId?}` : ouvre un compte de crédit ou prépayé |
| POST | `/api/v1/cormier/pos/accounts/:id/status` | `credit.manage` | `{status: Actif|Suspendu}` |
| POST | `/api/v1/cormier/pos/accounts/:id/payments` | `bills.print` ou `credit.manage` | `{clientRequestId, method, currency, amount, reference}` : créance ou acompte ; espèces → caisse ouverte |
| — | paiement de fiche | | lignes `Crédit` (`accountId` obligatoire) et `Compte prépayé` (compte du client) dans `/customers/:id/payments` |
| POST | `/api/v1/cormier/pos/void` | `orders.create` (+ approbation) | `{target: {lineId, qty} | {roundId} | {ticketId}, reason, comment?, approval?: {approverId, pin} | {requestId}}` |
| POST | `/api/v1/cormier/pos/rounds/:id/drop` | `orders.create` | Retire une commande en Hold (jamais partie en cuisine) |
| POST | `/api/v1/cormier/pos/transfer` | `orders.create` (+ approbation si paiement) | `{from, to, lines?, approval?}` : fiche entière ou lignes |
| GET | `/api/v1/cormier/pos/stock` | session | `{places, items[{id, sku?, n, u, stock, min, cost, loc, prepared?}], recipes{menuItemId: [[ingredientId, qté]]}, movements, deductions, cost}` ; coûts à 0 sans `inventory.manage` ni `reports.financial.view` (D-021) |
| — | envoi / lancement de tournée | | la réponse porte `stockAlerts: [{kind: SHORT|NO_RECIPE|NO_PLACE, item, place?}]` ; l'envoi n'est jamais refusé pour le stock |
| POST | `/api/v1/cormier/pos/stock/requests` | `stock.request` | `{clientRequestId, ingredientId, fromPlace, toPlace, quantity}` → demande DI-#### (D-022) |
| POST | `/api/v1/cormier/pos/stock/requests/:id` | selon l'étape | `{action: approve|reject|prepare|dispatch|receive, quantity?, reason?}` ; approve/reject `stock.approve` (pas le demandeur), prepare/dispatch `inventory.manage`, receive demandeur ou `stock.approve` |
| POST | `/api/v1/cormier/pos/stock/waste` | `stock.request` | `{clientRequestId, ingredientId, place, quantity, reason}` |
| POST | `/api/v1/cormier/pos/stock/counts` | `inventory.manage` ou `stock.approve` (+ approbation `stock.approve`) | `{clientRequestId, place, lines[{ingredientId, counted}], approval?}` → INV-#### |
| POST | `/api/v1/cormier/pos/voids/:id/review` | `stock.approve` | `{decision: waste|keep, reason}` : sort d'un article annulé « À vérifier » |
| — | `GET /stock` | | ajoute `requests`, `waste`, `voidReview`, `notices` (avis qualité) |
| POST | `/api/v1/cormier/pos/stock/rules/:menuItemId` | `menu.price` | `{type: recipe|direct|none, lines: [[ingredientId, qté]], reason}` (D-023) |
| POST | `/api/v1/cormier/pos/stock/production` | `production.record` ou `inventory.manage` | `{clientRequestId, ingredientId, quantity, expiry: AAAA-MM-JJ}` → lot PR-#### ; coût renvoyé seulement à qui voit les coûts |
| — | `GET /stock` | | ajoute `rules`, `preparations` (prévu, produit, consommé, perte, formule par unité), `prodlog` |
| GET | `/api/v1/cormier/pos/stock/foodcost?period=day|week|month` | `inventory.manage` ou `reports.financial.view` | `{period, from, to, departments[{name, beverage, sales, theoretical, real, theoreticalPct, realPct, courtesy, waste, countGap}], variances[{name, place, unit, theoretical, real, value}], total}` (D-024) |
| POST | `/api/v1/cormier/pos/stock/transformations/:id/runs` | `production.record`, `inventory.manage` (barman : Bar) | `{clientRequestId, quantity, amounts[], reason?}` → TR-#### à valider (D-025) |
| POST | `/api/v1/cormier/pos/stock/transformation-runs/:id/validate` | `stock.approve` ou `production.post`, pas l'auteur | `{approval?}` ; hors tolérance : approbation `stock.approve` |
| POST | `/api/v1/cormier/pos/stock/transformation-runs/:id/reject` | idem | `{reason}` |
| POST | `/api/v1/cormier/pos/stock/transformations/:id/settings` | `stock.approve` ou `production.post` | `{tolerance, maxHours, place}` |
| — | `GET /stock` | | ajoute `transformations`, `transformPending`, `transformLog`, `yieldNotices` |
| POST | `/api/v1/cormier/pos/stock/receptions` | `inventory.manage` | `{clientRequestId, supplierId, purchaseOrderId?, invoiceNo?, lines[{ingredientId, delivered, rejected, unitCost?, lot?, expiry?}]}` → BR-#### (D-026) |
| — | `GET /stock` | | ajoute `suppliers`, `purchaseOrders`, `receptions`, `priceNotices` |
| POST | `/api/v1/cormier/pos/purchasing/requests` | `purchase.manage` | `{clientRequestId, department, priority, budget?, notes?, lines[{ingredientId, quantity}]}` → DA-#### (D-027) |
| POST | `/api/v1/cormier/pos/purchasing/requests/:id/decision` | `purchase.approve`, pas le demandeur | `{decision: approve|reject, reason?}` (motif obligatoire si rejet) |
| POST | `/api/v1/cormier/pos/purchasing/requests/:id/quotes` | `purchase.manage` | `{clientRequestId, supplierId, leadDays, terms?, prices[{ingredientId, unitPrice}]}` → CT-#### |
| POST | `/api/v1/cormier/pos/purchasing/requests/:id/order` | `purchase.manage` | `{clientRequestId, quotationId}` ou `{clientRequestId, supplierId, prices[]}` (sans cotation) ; `expectedDate?` → BC-#### |
| POST | `/api/v1/cormier/pos/purchasing/receptions/:id/invoice` | `accounting.manage` | `{clientRequestId, invoiceNo, invoiceDate, dueDate?, amount}` → `{matched, gap}` ; erreurs `ALREADY_INVOICED`, `INVOICE_DUPLICATE` |
| POST | `/api/v1/cormier/pos/purchasing/invoices/:id/payments` | `accounting.manage` | `{clientRequestId, amount, method: Virement|Chèque|Espèces (trésorerie)|MonCash, reference?}` → `{rest}` ; erreurs `OVERPAY`, `INVOICE_CLOSED` ; hors caisse |
| — | `GET /stock` | | ajoute `purchaseRequests` (avec `quotes`), `poFlags`, `supplierInvoices` |
| POST | `/api/v1/cormier/pos/comp` | `orders.create` (+ approbation `orders.cancel`) | `{target: {lineId, qty}, reason, approval?}` : courtoisie sur une ligne |
| POST | `/api/v1/cormier/pos/refunds` | `bills.print` (+ approbation `refunds.process`) | `{clientRequestId, invoiceNo, amount, method: Cash HTG|Carte bancaire|MonCash|Avoir client, reason, approval?}` → avoir `AV-####` |
| POST / GET | `/api/v1/cormier/pos/approvals` | `orders.create` / session | Demande d'autorisation à distance ; liste (responsable : toutes, sinon les siennes) |
| POST | `/api/v1/cormier/pos/approvals/:id/decide` | `orders.cancel` | `{decision: approved|rejected}` ; valable 15 min, une fois |
| POST | `/api/v1/cormier/pos/cash/close` | `bills.print` + caissier assigné ou `cash.manage` | `{countedHtg, countedUsd, reason?}` → rapport Z ; écart : motif + `cash.manage` |

## Endpoints Cormier prévus
| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/v1/cormier/accounts/search?q=` | Compte ouvert par nom, téléphone, chambre, numéro |
| GET/POST | `/api/v1/cormier/exchange-rates` | Taux HTG/USD (historisé) |
| POST | `/api/v1/orders/:id/payments` | Paiement avec `currency` (taux figé côté serveur) |
| CRUD | `/api/v1/cormier/credit-accounts` | Comptes de crédit, relevés |
| POST | `/api/v1/orders/:id/tax-exemptions` | Retrait TCA/service charge (`tax.exempt` ou PIN superviseur) |
| CRUD | `/api/v1/cormier/cash-sessions` | Caisses, X/Z |
| CRUD | `/api/v1/cormier/internal-requests` | Demandes internes au store |

Règles : validation DTO stricte, calculs côté serveur, idempotence (`Idempotency-Key`) sur paiements et synchronisations, versionnement `/v1`.
