# Cormier RMS — Décisions

## D-001 — Base NodeDR OrderRestro, pas de réécriture
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Fork de `Raktim94/nodedr-restaurant-pos` ; stack conservée ; licence AGPL-3.0-only respectée.
- Statut : VALIDÉE.

## D-002 — Stratégie de branches
- `master` miroir upstream ; `main` stable Cormier ; `develop` intégration ; `feature/*` par module.
- Statut : VALIDÉE.

## D-003 — Devise comptable : HTG
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Devise principale et comptable : **HTG**.
- Chaque paiement est enregistré dans sa devise d'origine (HTG ou USD) avec le taux de change figé au moment du paiement.
- Conversion vers HTG pour comptabilité, rapports consolidés, dashboard et export QuickBooks.
- Rapports séparés par devise conservés (caisse, rapport X/Z).
- Statut : VALIDÉE.

## D-004 — Fiscalité JBS et crédits : retrait manuel des taxes sous permission
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Pas d'exonération automatique liée au type de client ou au mode de paiement.
- Un utilisateur autorisé peut retirer la TCA et/ou le service charge sur une commande ou une ligne.
- Règles :
  - Permission dédiée (`tax.exempt`), attribuée par rôle, désactivée par défaut.
  - Motif obligatoire (courtoisie JBS, crédit entreprise, repas employé, autre + commentaire).
  - Validation superviseur (PIN) si l'utilisateur n'a pas la permission.
  - Montant de taxe initial conservé et montant retiré enregistré.
  - Audit log : utilisateur, approbateur, date, ancienne/nouvelle valeur, motif.
  - Rapport « Taxes retirées » par motif, utilisateur et période.
- Calcul côté backend uniquement.
- Statut : VALIDÉE. Traitement légal à confirmer avec le comptable ; le système l'outille sans le présumer.

## D-005 — Mémoire projet : CLAUDE.md + docs/cormier/ (Devia non adopté)
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Source de vérité unique : `CLAUDE.md` + `docs/cormier/`.
- Devia non adopté (doublon, projet jeune, conflit possible avec `AGENTS.md`). Inspiration possible de ses checklists OWASP ASVS 5.0 / WCAG 2.2 pour `SECURITY.md`, avec un check CI maison.
- Statut : VALIDÉE.

## Décisions en attente
- Intégrations : version ASI PMS + documentation API ; QuickBooks Online ou Desktop.
- Go Phase 1.
