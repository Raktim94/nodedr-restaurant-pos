# CLAUDE.md — Cormier RMS

Instructions permanentes pour Claude Code sur ce dépôt.

## Projet
- **Cormier RMS** : système de gestion de restaurant pour Cormier Plage Resort (Cap-Haïtien, Haïti).
- Responsable : Ricardo Emmanuel Michel.
- Fork de NodeDR OrderRestro (`Raktim94/nodedr-restaurant-pos`), licence **AGPL-3.0-only**.
- Indépendant d'ORO POS (La Réserve).

## Sources de vérité
- Exigences : `docs/cormier/CORMIER_REQUIREMENTS.md`
- État : `docs/cormier/PROJECT_STATUS.md`
- Décisions : `docs/cormier/DECISIONS.md` (lire avant toute modification fonctionnelle)
- La documentation NodeDR d'origine est rangée dans `docs/nodedr/` (plus `docs/*.md` d'origine) : déplacée, jamais supprimée ni réécrite. `LICENSE`, `COPYRIGHT`, `NOTICE`, `MAINTAINERS.md`, `CONTRIBUTING.md`, `TRADEMARK_POLICY.md` restent à la racine (D-014).
- Ricardo fusionne lui-même les PR : pousser les branches et ouvrir/mettre à jour les PR, ne jamais fusionner.

## Stack (à conserver)
Next.js (`apps/web`) · NestJS (`apps/backend`) · TypeScript · Prisma · PostgreSQL 16 · Socket.IO · Docker · pnpm + turbo · Capacitor (`mobile/`).

## Branches
- `master` : miroir de l'upstream NodeDR, jamais modifié à la main.
- `main` : version stable Cormier.
- `develop` : intégration.
- `feature/*` : un module par branche (`feature/customer-pos`, `feature/multi-currency`, …), PR vers `develop`.
- Upstream : `git remote add upstream https://github.com/Raktim94/nodedr-restaurant-pos.git`, fusion testée sur une branche dédiée.

## Méthode
1. Comprendre le besoin, lire le code existant, réutiliser avant de créer.
2. Proposer un plan ; attendre validation pour tout changement structurel.
3. Implémenter, ajouter les tests, exécuter les tests.
4. Mettre à jour `PROJECT_STATUS.md`, `CHANGELOG.md`, `DECISIONS.md` si besoin.
5. Commit explicite seulement sur demande.

## Règles non négociables
- Pas de réécriture complète sans justification ; pas de changement de stack sans validation.
- Calculs financiers et fiscaux **côté backend uniquement**.
- Pas de double comptabilisation des ventes, pas de double déduction du stock, pas de transactions dupliquées en synchronisation (clés d'idempotence).
- Pas de secrets dans Git ; pas de données réelles de clients en développement ; pas de données fictives en production.
- Aucune écriture directe dans la base ASI PMS sans interface documentée et autorisée.
- Pas de contournement des permissions ; moindre privilège.
- Pas de déploiement automatique en production.
- Le POS fonctionne sans Internet (serveur local Cormier).
- Conserver les mentions de copyright NodeDR ; toute modification publiée reste sous AGPL-3.0.
- L'audit log ne contient ni mot de passe, ni secret, ni numéro de pièce d'identité complet.

## Décisions clés
- D-003 : devise comptable **HTG** ; paiements stockés dans leur devise d'origine avec taux figé.
- D-004 : aucune exonération automatique ; retrait manuel de TCA / service charge sous permission `tax.exempt`, motif obligatoire, audit.

## Commandes utiles
```bash
pnpm install --frozen-lockfile
pnpm --filter backend exec prisma generate
pnpm --filter backend test                 # unitaires
cd apps/backend && <FLAG>_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand <nom>
pnpm --filter web test
docker compose up --build                  # instance complète
```
