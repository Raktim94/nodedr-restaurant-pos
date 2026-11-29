#!/usr/bin/env bash
# Cormier RMS — met à jour la version en ligne de suivi (staging Contabo) depuis GitHub.
# Jamais utilisé pour la production (règle : pas de déploiement automatique en production).
#
# Usage : deploy/cormier/update-staging.sh [branche]   (défaut : develop)
set -euo pipefail
BRANCH="${1:-develop}"
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$DIR"

[ -f .env ] || { echo "Fichier .env manquant dans $DIR" >&2; exit 1; }
git fetch --prune origin
git checkout -q "$BRANCH"
git reset -q --hard "origin/$BRANCH"
export CORMIER_VERSION="$(git rev-parse --short HEAD)"
echo "Déploiement staging : $BRANCH @ $CORMIER_VERSION"
docker compose -f docker-compose.yml -f docker-compose.cormier.yml up -d --build --remove-orphans
docker image prune -f >/dev/null
docker compose -f docker-compose.yml -f docker-compose.cormier.yml ps
