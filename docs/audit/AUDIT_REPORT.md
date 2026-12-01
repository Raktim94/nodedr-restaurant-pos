# Audit Cormier RMS — passe full-system-repair

Date : 30 novembre 2026. Branche locale : `audit/full-system-repair`. Aucun push, aucun merge, aucun déploiement.

## Périmètre réellement couvert

Shell RMS (`apps/web/public/rms/index.html`), module `cormier-pos` (lecture du code et tests unitaires), décisions D-003 à D-027, cahier des charges, état des conteneurs locaux. Le dépôt NodeDR entier (toutes les pages Next, toutes les routes Nest, toutes les migrations) n'a pas été relu ligne par ligne. Les tests e2e n'ont pas été relancés : ils écriraient dans une base, et aucune base de test isolée n'a été ouverte pour cette passe.

## Référence de départ

| Contrôle | Résultat du 30/11/2026, cette passe |
|---|---|
| `GET /rms/index.html` sur le port 1995 | 200 |
| Santé API dans le conteneur backend | `{"status":"ok"}` |
| PostgreSQL | `pg_isready` : accepte les connexions |
| Tests unitaires `cormier-pos` (4 fichiers) | 18/18 |
| `rms-business-claims.test.ts` | 3/3 |

## Notes techniques (sur 100)

Ce ne sont pas des garanties. « Avant » = début de soirée, avant les correctifs du tableau de bord et de Rapports. « Après » = cette branche, limité à ce qui a été revu.

| Axe | Avant | Après | Preuve |
|---|---:|---:|---|
| Sécurité | 62 | 64 | `.env` ignoré. Pas de secret ajouté. Pas de nouveau pentest. Mot de passe SQL de lecture à révoquer (voir sécurité). |
| Stabilité | 55 | 70 | Rapports et tableau de bord ne tombent plus sur les données de démo. Santé API ok. Suite e2e non relancée. |
| Performance | 60 | 60 | Aucune mesure de requête ni de charge. |
| Qualité du code | 58 | 62 | Gardes ajoutées, libellés faux retirés, un test de non-régression sur les libellés. Le shell reste un seul fichier. |
| Intégrité des données | 70 | 72 | Aucune migration, aucune suppression. Les contraintes Prisma n'ont pas été rejouées sur une base vide. |
| Couverture fonctionnelle | 52 | 58 | Encaissement, caisse, stock, food cost et lecture ASI sont branchés. Exports, imprimantes et QuickBooks ne le sont pas. |
| Fiabilité financière | 68 | 70 | Totaux, taux et clôture sont côté serveur (D-003, D-015). Les rapports du catalogue ne sont pas des pièces comptables. |
| Fiabilité des stocks | 72 | 72 | Hold sans déduction lu dans `sendRound`. E2e stock non relancé ce soir. |
| UI/UX | 50 | 66 | Plus de page blanche sur Rapports. Le design n'a pas été refondu. Des boutons de rapport n'ont toujours pas d'export réel. |
| Maintenabilité | 55 | 58 | Rapports d'audit dans `docs/audit/`. Pas de découpage du shell. |
| Préparation production | 35 | 38 | L'essai local tient. La production non. |

## Décision

**NOT READY FOR PRODUCTION.**
