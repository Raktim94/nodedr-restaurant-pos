# Tests — 30 novembre 2026, passe full-system-repair

## Exécutés

| Essai | Résultat |
|---|---|
| Jest `asi-folio`, `id-doc`, `transform-plan`, `cormier-pos.totals` | 18/18, 0,215 s |
| `node --test apps/web/lib/rms-business-claims.test.ts` | 3/3 |
| `GET http://localhost:1995/rms/index.html` | 200 |
| Santé API dans `cormier-rms-backend` | `{"status":"ok"}` |
| `pg_isready` dans `cormier-rms-postgres` | accepte les connexions |
| Copie du shell vers le conteneur web | réussie |

## Non exécutés

Suite unitaire backend complète, e2e Cormier, e2e permissions, `tsc` backend, ESLint, tests web hors le fichier de libellés, Playwright, charge, sauvegarde, restauration, essai imprimante, essai QuickBooks, écriture ASI.

Le chiffre 704/704 du 30/11 dans `PROJECT_STATUS` vient d'un autre environnement. Il n'est pas un résultat de cette passe.

Les e2e n'ont pas été lancés contre la base d'essai qui contient les chambres et les comptes de développement.
