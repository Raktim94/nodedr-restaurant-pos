# Cormier RMS — Roadmap

| Phase | Contenu | Complexité | Dépend de | Branche |
|---|---|---|---|---|
| 0 — Analyse | Docs, gap analysis, tests existants | Fait (tests à rejouer) | — | develop |
| 1 — Foundation | Instance Docker dev, données fictives, 10 rôles, stations, fuseau America/Port-au-Prince, TCA, locale créole | M | 0 | feature/foundation |
| 2 — Customer POS | Types clients, chambre, zones, sans table, multi-jours, multi-serveurs | L | 1 | feature/customer-pos |
| 3 — Billing | Multidevise (D-003), MonCash/NatCash/chèque, comptes de crédit, JBS, prépayé, service charge, retrait de taxes (D-004), caisses multiples | XL | 2 | feature/multi-currency, feature/customer-credit |
| 4 — Cuisine & bar | Multi-stations, Epson/Bixolon, notifications « prêt » | M | 1 | feature/kitchen-bar |
| 5 — Stock & food cost | Demandes internes avec approbation, inventaires, food cost réel par département | L | 1 | feature/inventory, feature/food-cost |
| 6 — Achats | Configuration, fournisseurs multidevise | S–M | 3 | feature/procurement |
| 7 — Intégrations | ASI PMS, QuickBooks, WhatsApp, site, menu QR | L–XL | 3 + documentation | feature/asi-pms, … |
| 8 — Dashboard & rapports | JBS, crédits, chambres, par devise, taxes retirées | M | 3, 5 | feature/reporting |
| 9 — Déploiement | Traductions, sauvegarde/restauration, formation, pilote, production | M | Toutes | main |

Règle : chaque phase se termine par ses tests du `TEST_PLAN.md` au vert et une mise à jour de `PROJECT_STATUS.md`.
