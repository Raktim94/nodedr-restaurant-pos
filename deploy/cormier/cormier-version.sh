#!/usr/bin/env bash
# Cormier RMS — installer, revenir en arrière, transporter une VERSION publiée.
# Les images sont construites par GitHub (workflow « Cormier release ») ; ce
# script ne construit rien et ne se lance jamais tout seul.
#
#   deploy/cormier/cormier-version.sh status
#   deploy/cormier/cormier-version.sh install 0.1.0     # sauvegarde la base, puis installe
#   deploy/cormier/cormier-version.sh rollback          # revient à la version + base d'avant
#   deploy/cormier/cormier-version.sh export 0.1.0      # fichier pour clé USB
#   deploy/cormier/cormier-version.sh import cormier-rms-0.1.0.tar.gz
#
# À lancer depuis n'importe où ; le dossier du projet est trouvé tout seul.
set -euo pipefail

SELF="deploy/cormier/cormier-version.sh"
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$DIR"
REG="ghcr.io/ricardoemichel-eng"
STATE="$DIR/.cormier-version"            # version installée
PREV="$DIR/.cormier-version.previous"    # version + sauvegarde d'avant
BACKUPS="$DIR/backups"
DB_USER="nodedr"
DB_NAME="nodedr_restaurant"
COMPOSE=(docker compose -f docker-compose.yml -f docker-compose.cormier.yml -f deploy/cormier/docker-compose.release.yml)
LOCAL=(docker compose -f docker-compose.yml -f docker-compose.cormier.yml)
# The release file needs a version even for ps/exec: default to the installed one.
export CORMIER_VERSION="${CORMIER_VERSION:-$(cat "$STATE" 2>/dev/null || echo 0.0.0)}"

die() { echo "Erreur : $*" >&2; exit 1; }
sha256() { if command -v sha256sum >/dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }
valid() { [[ "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?$ ]] || die "version invalide « $1 » (ex. 0.1.0)"; }
images() { echo "$REG/cormier-rms-backend:$1 $REG/cormier-rms-web:$1"; }
port() { grep -E '^HOST_PORT=' .env 2>/dev/null | tail -1 | cut -d= -f2 || true; }

wait_healthy() {
  local url="http://localhost:$(port | grep . || echo 1995)/api/health"
  for _ in $(seq 1 60); do
    if curl -fsS -o /dev/null "$url"; then echo "Application en ligne : $url"; return 0; fi
    sleep 5
  done
  return 1
}

backup_db() {
  mkdir -p "$BACKUPS"
  local f="$BACKUPS/avant-$1-$(date +%Y%m%d-%H%M%S).dump"
  if "${COMPOSE[@]}" ps --status running postgres 2>/dev/null | grep -q postgres; then
    echo "Sauvegarde de la base → $f"
    "${COMPOSE[@]}" exec -T postgres pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$f"
    [ -s "$f" ] || die "sauvegarde vide, installation arrêtée"
    echo "$f"
  else
    echo "-"   # première installation : pas encore de base
  fi
}

cmd_status() {
  echo "Version installée : $(cat "$STATE" 2>/dev/null || echo 'aucune (construction locale ou première installation)')"
  [ -f "$PREV" ] && echo "Version précédente : $(cut -d' ' -f1 "$PREV") (sauvegarde : $(cut -d' ' -f2- "$PREV"))"
  "${COMPOSE[@]}" ps 2>/dev/null || true
}

cmd_install() {
  local v="${1:-}"; [ -n "$v" ] || die "indiquez la version : install 0.1.0"; valid "$v"
  [ -f .env ] || die "fichier .env manquant dans $DIR (voir docs/cormier/GUIDE_INSTALLATION.md)"
  local cur; cur="$(cat "$STATE" 2>/dev/null || echo '')"
  [ "$cur" = "$v" ] && { echo "La version $v est déjà installée."; return 0; }

  for img in $(images "$v"); do
    docker image inspect "$img" >/dev/null 2>&1 || docker pull "$img" \
      || die "image $img introuvable. Version publiée ? Sinon : import depuis la clé USB, ou docker login ghcr.io"
  done

  local dump; dump="$(backup_db "${cur:-local}" | tail -1)"
  echo "${cur:-local} $dump" > "$PREV"
  echo "Installation de la version $v…"
  CORMIER_VERSION="$v" "${COMPOSE[@]}" up -d --remove-orphans
  if wait_healthy; then
    echo "$v" > "$STATE"
    echo "Version $v installée. Retour possible : $SELF rollback"
  else
    echo "L'application ne répond pas après 5 minutes." >&2
    echo "Journaux : ${LOCAL[*]} logs --tail 80 backend" >&2
    echo "Pour revenir à la version d'avant : $SELF rollback" >&2
    exit 1
  fi
}

cmd_rollback() {
  [ -f "$PREV" ] || die "aucune version précédente enregistrée"
  local v dump; v="$(cut -d' ' -f1 "$PREV")"; dump="$(cut -d' ' -f2- "$PREV")"
  echo "Retour à la version : $v"
  if [ "$dump" != "-" ]; then
    [ -f "$dump" ] || die "sauvegarde introuvable : $dump"
    echo "La base sera remise telle qu'elle était AVANT la mise à jour ($dump)."
    echo "Les ventes enregistrées depuis seront PERDUES (pensez à les noter)."
    read -r -p "Tapez RESTAURER pour continuer : " ok
    [ "$ok" = "RESTAURER" ] || die "annulé"
  fi
  "${COMPOSE[@]}" stop backend web
  if [ "$dump" != "-" ]; then
    "${COMPOSE[@]}" exec -T postgres \
      pg_restore -U "$DB_USER" -d "$DB_NAME" --clean --if-exists --no-owner < "$dump"
  fi
  if [ "$v" = "local" ]; then
    echo "La version d'avant était une construction locale : reconstruction depuis le code actuel."
    "${LOCAL[@]}" up -d --build
    rm -f "$STATE"
  else
    CORMIER_VERSION="$v" "${COMPOSE[@]}" up -d
    echo "$v" > "$STATE"
  fi
  wait_healthy || die "l'application ne répond pas, voir les journaux"
  rm -f "$PREV"
  echo "Retour terminé."
}

cmd_export() {
  local v="${1:-}"; [ -n "$v" ] || die "indiquez la version : export 0.1.0"; valid "$v"
  for img in $(images "$v"); do docker image inspect "$img" >/dev/null 2>&1 || docker pull "$img"; done
  local f="cormier-rms-$v.tar.gz"
  echo "Création de $f (quelques minutes)…"
  # shellcheck disable=SC2046
  docker save $(images "$v") | gzip > "$f"
  sha256 "$f" > "$f.sha256"
  echo "Copiez sur la clé USB : $f et $f.sha256"
}

cmd_import() {
  local f="${1:-}"; [ -f "$f" ] || die "fichier introuvable : $f"
  if [ -f "$f.sha256" ]; then
    (cd "$(dirname "$f")" && sha256 -c "$(basename "$f").sha256") || die "fichier abîmé (somme de contrôle différente)"
  else
    echo "Attention : pas de fichier $f.sha256, intégrité non vérifiée."
  fi
  gunzip -c "$f" | docker load
  echo "Images chargées. Installez ensuite : $SELF install <version>"
}

case "${1:-}" in
  status) cmd_status ;;
  install) cmd_install "${2:-}" ;;
  rollback) cmd_rollback ;;
  export) cmd_export "${2:-}" ;;
  import) cmd_import "${2:-}" ;;
  *) sed -n '2,11p' "$SELF"; exit 1 ;;
esac
