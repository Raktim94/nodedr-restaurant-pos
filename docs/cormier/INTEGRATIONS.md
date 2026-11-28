# Cormier RMS — Intégrations

Socle existant NodeDR : Integration API (`/api/v1/integrations`, clés `ordr_ext_…`, côté serveur uniquement), webhooks, MCP (clés personnelles), export comptable (`docs/ACCOUNTING-EXPORT.md`). Voir `docs/INTEGRATIONS.md` et `docs/integrations-api.md`.

## ASI PMS — BLOCKED (priorité haute)
Objectifs : clients hébergés, chambres occupées, vérification du séjour, transfert des consommations autorisées vers le folio, rapprochement, gestion des erreurs et doublons.
Prérequis :
- [ ] Version exacte d'ASI PMS installée à Cormier
- [ ] Documentation technique / API officielle (ou interface d'export autorisée)
- [ ] Permissions et compte d'intégration
- [ ] Environnement de test avec données fictives
Principes : aucune écriture directe en base ; clé d'idempotence par transfert ; file d'attente locale si ASI PMS indisponible ; vérification du statut du séjour avant chaque charge.

## QuickBooks — BLOCKED
- [ ] Online ou Desktop, version exacte
- Online : API REST + OAuth2. Desktop : SDK / Web Connector (QBWC).
- Mapping configurable comptes QuickBooks ↔ ventes, paiements, achats, dépenses, créances, dettes.
- Montants en HTG (D-003), écritures validées uniquement, identifiant externe pour éviter les doublons.

## Site web Cormier / menu QR
- Via Integration API ; publication contrôlée par l'administrateur.
- Exposés : catégories, produits, photos, descriptions, prix, disponibilité, allergènes. Jamais coûts, stocks, données personnelles ou financières.
- Langues : fr, en, ht.

## WhatsApp — NEW DEVELOPMENT
- WhatsApp Business Platform (API officielle) ; consentement client enregistré ; opt-out respecté.
- Cas : confirmation de réservation, facture sur demande, relevé de compte, notification de commande.
