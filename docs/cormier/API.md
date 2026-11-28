# Cormier RMS — API

## Existant NodeDR
- API REST NestJS sous `/api/v1`, authentification JWT (cookies), permissions par rôle.
- Integration API : `/api/v1/integrations` (clés `ordr_ext_…`, scopes, limites par minute) — voir `docs/integrations-api.md`.
- MCP : `/api/v1/mcp` (clés personnelles) — jamais dans un site web.
- Temps réel : Socket.IO (commandes, KDS).

## Endpoints Cormier prévus
| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/v1/cormier/accounts/search?q=` | Compte ouvert par nom, téléphone, chambre, numéro |
| PATCH | `/api/v1/orders/:id/zone` | Changement de zone |
| GET/POST | `/api/v1/cormier/exchange-rates` | Taux HTG/USD (historisé) |
| POST | `/api/v1/orders/:id/payments` | Paiement avec `currency` (taux figé côté serveur) |
| CRUD | `/api/v1/cormier/credit-accounts` | Comptes de crédit, relevés |
| POST | `/api/v1/orders/:id/tax-exemptions` | Retrait TCA/service charge (`tax.exempt` ou PIN superviseur) |
| CRUD | `/api/v1/cormier/cash-sessions` | Caisses, X/Z |
| CRUD | `/api/v1/cormier/internal-requests` | Demandes internes au store |

Règles : validation DTO stricte, calculs côté serveur, idempotence (`Idempotency-Key`) sur paiements et synchronisations, versionnement `/v1`.
