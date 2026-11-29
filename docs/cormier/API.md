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
