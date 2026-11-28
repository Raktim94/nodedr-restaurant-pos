# Cormier RMS — Déploiement

## Environnements
| Env | Où | Base | Secrets |
|---|---|---|---|
| Development | Poste local | PostgreSQL Docker, données fictives | `.env` local, hors Git |
| Staging | Contabo (instance de test) | Base dédiée | `.env` staging |
| Production | Serveur local Cormier | PostgreSQL local, non exposé | `.env` production, accès restreint |
| Cloud | Contabo | Sauvegardes chiffrées | Clé de chiffrement hors serveur |

## Installation de développement
Prérequis : Docker, Node 22, pnpm, accès Internet à `registry.npmjs.org`, `binaries.prisma.sh`, Docker Hub, `ghcr.io`.
```bash
git clone https://github.com/ricardoemichel-eng/cormier-rms.git
cd cormier-rms && git checkout develop
cp apps/backend/.env.example apps/backend/.env   # renseigner JWT_SECRET
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env
docker compose up --build
```
Frontend : http://localhost:1995. Backend : port 4000 (réseau interne). PostgreSQL non publié sur l'hôte (décommenter `ports` uniquement en dev).

Sans Docker :
```bash
pnpm install --frozen-lockfile
cd apps/backend && npx prisma generate && npx prisma migrate deploy
pnpm dev
```

## Production (serveur local Cormier)
- VLAN dédié POS/KDS ; PostgreSQL jamais exposé ; HTTPS pour tout accès distant (VPN de préférence).
- Imprimantes ESC/POS en IP fixe.
- Mises à jour : validation en staging, sauvegarde avant migration, plan de retour arrière (image précédente + dump).

## Sauvegardes
- Quotidiennes, automatiques (module `backup` NodeDR), chiffrées.
- Copie locale + copie distante Contabo ; rétention configurable (ex. 14 quotidiennes, 8 hebdomadaires, 12 mensuelles).
- Vérification d'intégrité et test de restauration mensuel en environnement isolé (T26).

## Checklist production
Version stable · tests verts · migrations vérifiées · sauvegarde disponible · secrets sécurisés · permissions validées · impression testée · multidevise testée · fiscalité validée par le comptable · formation · procédure de restauration · monitoring · plan de retour.
