#!/usr/bin/env bash
# Cormier RMS — sauvegarde chiffrée locale + copie distante (Contabo Object Storage).
#
# Ce que fait le script :
#   1. pg_dump de la base (format custom) depuis le conteneur postgres ;
#   2. archive du volume des fichiers envoyés (photos du menu, logos…) ;
#   3. empreintes SHA-256, puis chiffrement AES-256 (openssl, clé dérivée PBKDF2) ;
#   4. copie dans BACKUP_LOCAL_DIR, puis envoi vers Contabo avec rclone ;
#   5. suppression des copies plus anciennes que les durées de rétention.
#
# Rien n'est envoyé en clair : seuls les fichiers .enc quittent le serveur.
# La phrase de passe ne doit JAMAIS être stockée sur Contabo ni dans Git :
# garder une copie hors ligne (coffre, clé USB en lieu sûr) — sans elle, les
# sauvegardes sont illisibles.
#
# Usage : sudo deploy/cormier/backup-offsite.sh [/etc/cormier-rms/backup.env]
set -euo pipefail

CONF="${1:-/etc/cormier-rms/backup.env}"
[ -r "$CONF" ] || { echo "Configuration introuvable : $CONF (voir backup.env.example)" >&2; exit 1; }
# shellcheck disable=SC1090
. "$CONF"

: "${COMPOSE_DIR:?COMPOSE_DIR manquant}"
: "${BACKUP_PASSPHRASE_FILE:?BACKUP_PASSPHRASE_FILE manquant}"
: "${BACKUP_LOCAL_DIR:=/var/backups/cormier-rms}"
: "${RCLONE_REMOTE:=}"              # ex. contabo:cormier-rms-backups (vide = pas de copie distante)
: "${RETENTION_LOCAL_DAYS:=14}"
: "${RETENTION_REMOTE_DAYS:=90}"
: "${DB_USER:=nodedr}"
: "${DB_NAME:=nodedr_restaurant}"
COMPOSE=(docker compose -f "$COMPOSE_DIR/docker-compose.yml" -f "$COMPOSE_DIR/docker-compose.cormier.yml")

[ -r "$BACKUP_PASSPHRASE_FILE" ] || { echo "Phrase de passe illisible : $BACKUP_PASSPHRASE_FILE" >&2; exit 1; }
command -v openssl >/dev/null || { echo "openssl requis" >&2; exit 1; }
if [ -n "$RCLONE_REMOTE" ]; then command -v rclone >/dev/null || { echo "rclone requis pour la copie distante" >&2; exit 1; }; fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
umask 077
mkdir -p "$BACKUP_LOCAL_DIR"

log() { echo "[$(date -u +%FT%TZ)] $*"; }

log "Dump de la base $DB_NAME"
"${COMPOSE[@]}" exec -T postgres pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$WORK/db.dump"
[ -s "$WORK/db.dump" ] || { echo "Dump vide : arrêt" >&2; exit 1; }

log "Archive des fichiers envoyés"
"${COMPOSE[@]}" exec -T backend tar czf - -C /data uploads > "$WORK/uploads.tar.gz"

( cd "$WORK" && sha256sum db.dump uploads.tar.gz > SHA256SUMS )
tar cf "$WORK/cormier-rms-$STAMP.tar" -C "$WORK" db.dump uploads.tar.gz SHA256SUMS

log "Chiffrement AES-256"
OUT="$BACKUP_LOCAL_DIR/cormier-rms-$STAMP.tar.enc"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt \
  -in "$WORK/cormier-rms-$STAMP.tar" -out "$OUT" -pass "file:$BACKUP_PASSPHRASE_FILE"
sha256sum "$OUT" | awk '{print $1}' > "$OUT.sha256"
log "Copie locale : $OUT ($(du -h "$OUT" | cut -f1))"

if [ -n "$RCLONE_REMOTE" ]; then
  log "Envoi vers $RCLONE_REMOTE"
  rclone copy "$OUT" "$RCLONE_REMOTE/" --s3-no-check-bucket
  rclone copy "$OUT.sha256" "$RCLONE_REMOTE/" --s3-no-check-bucket
  rclone check "$BACKUP_LOCAL_DIR" "$RCLONE_REMOTE" --one-way --include "$(basename "$OUT")" >/dev/null
  log "Copie distante vérifiée"
  rclone delete "$RCLONE_REMOTE/" --min-age "${RETENTION_REMOTE_DAYS}d" --include "cormier-rms-*.tar.enc*" || true
fi

find "$BACKUP_LOCAL_DIR" -name 'cormier-rms-*.tar.enc*' -mtime +"$RETENTION_LOCAL_DAYS" -delete
log "Sauvegarde terminée"
