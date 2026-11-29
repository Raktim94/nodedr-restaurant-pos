# Cormier RMS — Guide pas à pas : copie sur le PC, installation locale, sauvegarde Contabo, version en ligne de suivi

Public : Ricardo Emmanuel Michel. Mis à jour : 29/11/2026.

Les quatre parties sont indépendantes. Ordre conseillé : **A → B → D → C**.

| Partie | Objectif | Où |
|---|---|---|
| A | Garder une copie complète du code sur ton PC | Ton PC |
| B | Faire tourner Cormier RMS chez toi pour tester | Ton PC |
| C | Sauvegardes chiffrées automatiques, copie sur Contabo | Serveur Cormier (plus tard), et dès maintenant sur le VPS de suivi |
| D | Version en ligne pour suivre l'avancement | VPS Contabo |

Rappels :
- Jamais de vraies données clients hors production (pas de vrais noms, téléphones, pièces d'identité dans B et D).
- Jamais de secret dans Git (`.env`, mots de passe, clés).
- La production (serveur local de Cormier) ne se met jamais à jour automatiquement : on valide d'abord en D.

---

## A. Copie du code sur ton PC

GitHub garde déjà tout l'historique. La copie sur ton PC protège contre une perte du compte GitHub.

1. Installer **Git** : https://git-scm.com/downloads (Windows : laisser les options par défaut).
2. Ouvrir un terminal (Windows : « Git Bash ») et choisir un dossier, par exemple `Documents/Cormier` :
   ```bash
   cd ~/Documents
   git clone https://github.com/ricardoemichel-eng/cormier-rms.git
   cd cormier-rms
   git fetch --all
   ```
3. Mettre à jour la copie (après chaque PR, ou une fois par semaine) :
   ```bash
   cd ~/Documents/cormier-rms
   git fetch --all --prune
   git pull
   ```
4. Copie d'archive datée (à mettre sur un disque externe) :
   ```bash
   git bundle create ~/Documents/cormier-rms-$(date +%Y%m%d).bundle --all
   ```
   Un fichier `.bundle` contient tout le dépôt (toutes les branches). Restauration : `git clone cormier-rms-AAAAMMJJ.bundle cormier-rms`.

Alternative sans terminal : **GitHub Desktop** (https://desktop.github.com) → *Clone repository* → `cormier-rms` → bouton *Fetch origin* pour mettre à jour.

---

## B. Installation locale (PC de test)

### B1. Prérequis
- **Docker Desktop** (Windows 10/11 ou macOS) : https://www.docker.com/products/docker-desktop — sous Windows, accepter l'activation de WSL 2 et redémarrer.
- 8 Go de RAM minimum (16 Go conseillé), 15 Go d'espace disque libre.
- La copie du code (partie A).

### B2. Configuration
Dans le dossier `cormier-rms` :
```bash
git checkout develop
cp .env.example .env
```
Ouvrir `.env` dans un éditeur et remplacer :
```ini
POSTGRES_PASSWORD=<mot de passe généré>
JWT_SECRET=<chaîne aléatoire de 64 caractères>
INTEGRATION_SECRET_KEY=<autre chaîne aléatoire de 64 caractères>
FRONTEND_ORIGIN=http://localhost:1995
HOST_PORT=1995
COOKIE_SECURE=false
```
Générer une chaîne aléatoire : `openssl rand -hex 32` (Git Bash ou macOS).

### B3. Démarrage
```bash
docker compose -f docker-compose.yml -f docker-compose.cormier.yml up -d --build
```
- Première fois : 10 à 20 minutes (construction des images).
- Toujours utiliser **les deux fichiers** : `docker-compose.cormier.yml` empêche le bouton « Mettre à jour » de remplacer Cormier par la version NodeDR d'origine.
- Ouvrir http://localhost:1995 → créer le compte propriétaire (données fictives).

Vérifier l'état : `docker compose -f docker-compose.yml -f docker-compose.cormier.yml ps` (les 3 services `postgres`, `backend`, `web` doivent être `running`/`healthy`).

### B4. Tester une PR avant de la valider
```bash
git fetch --all
git checkout feature/customer-pos        # nom de la branche de la PR
docker compose -f docker-compose.yml -f docker-compose.cormier.yml up -d --build
```
Revenir à `develop` après le test : `git checkout develop` puis la même commande `up -d --build`.

### B5. Arrêter, journaux, remise à zéro
```bash
docker compose -f docker-compose.yml -f docker-compose.cormier.yml stop          # arrêter
docker compose -f docker-compose.yml -f docker-compose.cormier.yml logs -f backend   # journaux
docker compose -f docker-compose.yml -f docker-compose.cormier.yml down -v       # TOUT effacer (base comprise)
```

### B6. Développement sans Docker (optionnel)
Node.js 22 + pnpm 11 + PostgreSQL 16 :
```bash
corepack enable
pnpm install --frozen-lockfile
pnpm --filter "./packages/**" build
cd apps/backend && npx prisma generate && npx prisma migrate deploy && cd ../..
pnpm dev
```

---

## C. Sauvegardes chiffrées et copie sur Contabo

Deux niveaux :
1. **Sauvegarde intégrée NodeDR** (Paramètres → Sauvegarde) : envoie un dump vers un stockage S3, **non chiffré**. À n'utiliser que vers un stockage dont tu contrôles l'accès.
2. **Script Cormier** `deploy/cormier/backup-offsite.sh` (recommandé, exigé par D-007) : dump de la base + fichiers envoyés, empreintes SHA-256, **chiffrement AES-256 avant l'envoi**, copie locale + copie Contabo, rétention automatique.

### C1. Créer le stockage Contabo
1. Panneau Contabo → **Object Storage** → commander (250 Go suffisent) ; choisir la région la plus proche (US-East).
2. Créer un bucket : `cormier-rms-backups` (privé).
3. **Object Storage → Credentials** : noter `Access Key`, `Secret Key` et l'URL S3 (ex. `https://usc1.contabostorage.com`).

### C2. Préparer le serveur (Linux : VPS de suivi ou futur serveur Cormier)
```bash
sudo apt install -y rclone openssl
rclone config
```
Réponses : `n` (nouveau) → nom `contabo` → type `s3` → provider `Other` → `access_key_id` / `secret_access_key` (étape C1) → `endpoint` = l'URL S3 Contabo → laisser le reste par défaut.
Tester : `rclone lsd contabo:` doit lister `cormier-rms-backups`.

### C3. Configurer le script
```bash
sudo mkdir -p /etc/cormier-rms
sudo cp /opt/cormier-rms/deploy/cormier/backup.env.example /etc/cormier-rms/backup.env
sudo chmod 600 /etc/cormier-rms/backup.env
openssl rand -base64 48 | sudo tee /etc/cormier-rms/backup.pass >/dev/null
sudo chmod 600 /etc/cormier-rms/backup.pass
sudo nano /etc/cormier-rms/backup.env     # vérifier COMPOSE_DIR et RCLONE_REMOTE
```
**Important** : copier le contenu de `/etc/cormier-rms/backup.pass` dans un endroit sûr **hors du serveur et hors de Contabo** (gestionnaire de mots de passe + copie papier dans un coffre). Sans cette phrase, aucune sauvegarde n'est récupérable.

Le fichier rclone contenant les clés Contabo est dans `~/.config/rclone/rclone.conf` de l'utilisateur qui lance le script (root si `sudo`) : il ne doit jamais aller dans Git.

### C4. Premier essai, puis automatisation
```bash
sudo /opt/cormier-rms/deploy/cormier/backup-offsite.sh
rclone ls contabo:cormier-rms-backups
```
Tous les jours à 2 h 30 :
```bash
echo '30 2 * * * root /opt/cormier-rms/deploy/cormier/backup-offsite.sh >> /var/log/cormier-backup.log 2>&1' | sudo tee /etc/cron.d/cormier-rms-backup
```
Rétention par défaut : 14 jours en local, 90 jours sur Contabo (modifiable dans `backup.env`).

### C5. Test de restauration (une fois par mois, TEST 26)
```bash
rclone copy contabo:cormier-rms-backups/cormier-rms-AAAAMMJJTHHMMSSZ.tar.enc /tmp/
rclone copy contabo:cormier-rms-backups/cormier-rms-AAAAMMJJTHHMMSSZ.tar.enc.sha256 /tmp/
sudo /opt/cormier-rms/deploy/cormier/restore-test.sh /tmp/cormier-rms-AAAAMMJJTHHMMSSZ.tar.enc /etc/cormier-rms/backup.pass
```
Le script restaure dans un conteneur PostgreSQL **jetable** (la vraie base n'est pas touchée) et affiche le nombre de tables et de commandes. Noter la date et le résultat dans `PROJECT_STATUS.md`.

Restauration réelle (incident) : procédure à rédiger avec la mise en production ; ne jamais restaurer sur la production sans dump préalable de l'état actuel.

---

## D. Version en ligne de suivi (VPS Contabo)

But : une adresse web pour suivre l'avancement et faire tester l'équipe, avec **uniquement des données fictives**. Ce n'est pas la production.

### D1. Commander et sécuriser le VPS
1. Contabo → **Cloud VPS** (4 vCPU / 8 Go RAM minimum), image **Ubuntu 24.04**.
2. DNS : créer un enregistrement **A** `rms-suivi.<ton-domaine>` → IP du VPS (chez le fournisseur du domaine).
3. Connexion : `ssh root@IP_DU_VPS`, puis :
```bash
adduser ricardo && usermod -aG sudo ricardo
apt update && apt -y upgrade
apt install -y ufw fail2ban git
ufw allow OpenSSH && ufw allow 80,443/tcp && ufw --force enable
```
4. Mettre ta clé SSH (`ssh-copy-id ricardo@IP_DU_VPS` depuis ton PC), puis désactiver la connexion root par mot de passe (`PermitRootLogin no`, `PasswordAuthentication no` dans `/etc/ssh/sshd_config`, puis `systemctl restart ssh`).

### D2. Docker et le code
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ricardo   # se déconnecter / reconnecter
sudo mkdir -p /opt/cormier-rms && sudo chown ricardo /opt/cormier-rms
git clone https://github.com/ricardoemichel-eng/cormier-rms.git /opt/cormier-rms
cd /opt/cormier-rms && git checkout develop && cp .env.example .env && nano .env
```
`.env` de la version de suivi :
```ini
POSTGRES_PASSWORD=<openssl rand -hex 24>
JWT_SECRET=<openssl rand -hex 32>
INTEGRATION_SECRET_KEY=<openssl rand -hex 32>
FRONTEND_ORIGIN=https://rms-suivi.<ton-domaine>
PUBLIC_BASE_URL=https://rms-suivi.<ton-domaine>
HOST_PORT=127.0.0.1:1995
COOKIE_SECURE=true
TRUST_PROXY=1
```
`HOST_PORT=127.0.0.1:1995` : l'application n'est joignable qu'à travers HTTPS (Caddy), jamais directement.

Démarrer :
```bash
./deploy/cormier/update-staging.sh develop
```

### D3. HTTPS avec Caddy
```bash
sudo apt install -y caddy
sudo cp /opt/cormier-rms/deploy/cormier/Caddyfile.example /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile      # remplacer rms-suivi.example.com par ton sous-domaine
sudo systemctl reload caddy
```
Ouvrir `https://rms-suivi.<ton-domaine>` → créer le compte propriétaire avec un **mot de passe fort** et activer la double authentification. L'en-tête `noindex` empêche Google d'indexer le site.

### D4. Mettre à jour après chaque PR fusionnée
```bash
ssh ricardo@IP_DU_VPS
/opt/cormier-rms/deploy/cormier/update-staging.sh develop
```
Pour montrer une PR avant fusion : `update-staging.sh feature/customer-pos`, puis revenir sur `develop`.

### D5. Sauvegarder aussi la version de suivi
Appliquer la partie C sur ce VPS (`COMPOSE_DIR=/opt/cormier-rms`) : ça valide la procédure de sauvegarde avant le serveur Cormier.

---

## Dépannage rapide
| Problème | Vérification |
|---|---|
| Page blanche / erreur 502 | `docker compose -f docker-compose.yml -f docker-compose.cormier.yml logs --tail 100 backend` |
| « JWT_SECRET is missing » | `.env` absent ou vide dans le dossier du dépôt |
| Port 1995 occupé | changer `HOST_PORT` dans `.env` |
| Le bouton « Mettre à jour » propose une version NodeDR | normal : il est désactivé par `docker-compose.cormier.yml` ; les mises à jour Cormier passent par Git |
| Sauvegarde : « Phrase de passe illisible » | droits du fichier `backup.pass` (lancer avec `sudo`) |
