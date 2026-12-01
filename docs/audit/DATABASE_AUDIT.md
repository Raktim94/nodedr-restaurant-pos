# Base de données — 30 novembre 2026

Aucune migration lancée. Aucune donnée supprimée. `pg_isready` sur `cormier-rms-postgres` : connexions acceptées.

## Schéma Cormier (lu dans `docs/cormier/DATABASE.md`, pas revalidé par un diff Prisma ce soir)

- Paiements `cormier_payments` : devise d'origine, taux figé, équivalent HTG. Clé d'idempotence.
- Facture `cormier_order_billing`, numéro `F-RMS-####`.
- Annulations `cormier_voids` avec `disposition` et revue (D-022).
- Stock : `cormier_stock_usage` unique par ligne et ingrédient (pas de double déduction). Emplacements, demandes DI, pertes, comptages INV.
- Crédit : `cormier_account_entries` en HTG.
- Avoirs `cormier_refunds`, courtoisies de ligne `cormier_comps`.
- Pièce d'identité chiffrée.

## Risques notés, non mesurés sur la base vivante

- Les clients de seed (crédits de démo) sont encore dans la base d'essai. Ils ne sont pas les occupants ASI. Les effacer demanderait une autorisation.
- Pas de contrôle d'orphelins ni d'`EXPLAIN` dans cette passe.
- Les montants financiers du POS Cormier sont calculés côté serveur. La précision décimale n'a pas été recontrôlée par une requête SQL ce soir.
- Sauvegarde : scripts présents (`backup-offsite.sh`, `restore-test.sh`). Aucun dump ni restauration exécutés.

## Interdit sans accord

Migration destructive, `prisma migrate reset`, suppression de lignes, restauration par-dessus la base d'essai.
