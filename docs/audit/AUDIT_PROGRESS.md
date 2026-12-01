# Reprise d'audit

Mis à jour : 30 novembre 2026, fin de la passe demandée « full-system-repair ».

## Phase

Passe clôturée pour cette session. Décision : **NOT READY FOR PRODUCTION**. L'application locale est ouvrable pour la validation manuelle.

## Fait

- Branche `audit/full-system-repair` (locale, non poussée).
- Correctifs C1, C2, H1, H2 (libellé), H3, H4, H5, M1, M4. Commits `816c3a5`, `4faee9f`.
- Documents de `docs/audit/` listés par la mission.
- Tests de cette passe : 18 unitaires Cormier, 3 libellés, HTTP 200, santé API, Postgres prêt.

## Non fait — prochaine action si une session reprend

1. Base PostgreSQL de test isolée, puis e2e `cormier-billing`, `cormier-stock`, `cormier-pos`, `cormier-stations`. Ne pas viser la base d'essai actuelle.
2. `tsc` backend pour confirmer la fin de `TS2531` hors de l'image déjà construite.
3. Rechargement navigateur : date de rapport, bandeau, onglet chambres.
4. Ne pas implémenter QuickBooks, l'écriture ASI, ni un faux PDF.
5. Ne pas pousser sans accord de Ricardo.

## Blocages

- Pas d'imprimante sur le réseau de cette session.
- Version QuickBooks inconnue.
- Écriture ASI interdite.
- Restauration de sauvegarde non lancée (opération sur une base).
- Secret SQL à révoquer hors Git.

## Décisions tenues

Pas de nouvelle règle métier. Pas de simulation d'intégration. Pas de migration. Pas de push.
