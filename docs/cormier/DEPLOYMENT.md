# Cormier RMS — Déploiement

Guide pas à pas (copie sur PC, installation locale, sauvegardes Contabo, version en ligne de suivi) : **[GUIDE_INSTALLATION.md](GUIDE_INSTALLATION.md)**.

**Toujours lancer Docker Compose avec la surcharge Cormier** : `docker compose -f docker-compose.yml -f docker-compose.cormier.yml …`. Elle nomme les images `cormier-rms-*` (construites localement) et désactive l'updater NodeDR, qui sinon remplacerait le code Cormier par l'image NodeDR publiée.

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
docker compose -f docker-compose.yml -f docker-compose.cormier.yml up -d --build
```
Frontend : http://localhost:1995. Backend : port 4000 (réseau interne). PostgreSQL non publié sur l'hôte (décommenter `ports` uniquement en dev).

Sans Docker :
```bash
pnpm install --frozen-lockfile
cd apps/backend && npx prisma generate && npx prisma migrate deploy
pnpm dev
```

## Version en ligne de suivi (staging Contabo)
- VPS Ubuntu 24.04, Docker, `deploy/cormier/update-staging.sh <branche>` (jamais pour la production).
- Caddy en frontal HTTPS (`deploy/cormier/Caddyfile.example`, `noindex`) ; application liée à `127.0.0.1:1995` ; `COOKIE_SECURE=true`, `TRUST_PROXY=1`.
- Données fictives uniquement ; compte propriétaire avec double authentification.

## Production (serveur local Cormier)
- VLAN dédié POS/KDS ; PostgreSQL jamais exposé ; HTTPS pour tout accès distant (VPN de préférence).
- Imprimantes ESC/POS en IP fixe.
- Mises à jour : validation en staging, sauvegarde avant migration, plan de retour arrière (image précédente + dump).

## Sauvegardes
- Script `deploy/cormier/backup-offsite.sh` (cron quotidien) : `pg_dump` + fichiers envoyés, SHA-256, chiffrement AES-256 (openssl, PBKDF2) **avant** l'envoi, copie locale + Contabo Object Storage (rclone). Phrase de passe hors serveur et hors Contabo.
- Test de restauration : `deploy/cormier/restore-test.sh` (conteneur PostgreSQL jetable).
- Le module `backup` NodeDR (S3) n'est pas chiffré : réservé à un stockage privé, en complément.
- Copie locale + copie distante Contabo ; rétention configurable (ex. 14 quotidiennes, 8 hebdomadaires, 12 mensuelles).
- Vérification d'intégrité et test de restauration mensuel en environnement isolé (T26).

## Checklist production
Version stable · tests verts · migrations vérifiées · sauvegarde disponible · secrets sécurisés · permissions validées · impression testée · multidevise testée · fiscalité validée par le comptable · formation · procédure de restauration · monitoring · plan de retour.
