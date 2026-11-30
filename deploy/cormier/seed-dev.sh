#!/usr/bin/env bash
# Cormier RMS — charge les DONNÉES DE TEST (catalogue de la maquette, clients
# fictifs, 10 profils de personnel) dans l'instance Docker de ce poste.
# Pour un poste de développement ou d'essai uniquement : jamais au serveur Cormier
# en production (règle : pas de données fictives en production).
#
#   deploy/cormier/seed-dev.sh
#
# Demande le mot de passe des comptes (10 caractères minimum, non affiché) et le
# PIN de test du personnel. Peut être relancé : il complète sans dupliquer.
set -euo pipefail
cd "$(dirname "$0")/../.."
COMPOSE=(docker compose -f docker-compose.yml -f docker-compose.cormier.yml)

read -r -s -p "Mot de passe des comptes de test (10 caractères min.) : " PASS; echo
[ "${#PASS}" -ge 10 ] || { echo "Mot de passe trop court." >&2; exit 1; }
read -r -p "PIN de test du personnel (4 à 8 chiffres, vide = aucun) : " PIN
[ -z "$PIN" ] || [[ "$PIN" =~ ^[0-9]{4,8}$ ]] || { echo "PIN invalide." >&2; exit 1; }

"${COMPOSE[@]}" exec -T \
  -e NODE_ENV=development \
  -e TS_NODE_SKIP_PROJECT=true \
  -e 'TS_NODE_COMPILER_OPTIONS={"module":"commonjs","moduleResolution":"node"}' \
  -e CORMIER_SEED_PASSWORD="$PASS" \
  -e CORMIER_SEED_PIN="$PIN" \
  backend npx ts-node --transpile-only prisma/seed-cormier.ts

echo "Connexion administrateur : admin@cormier.local (mot de passe saisi ci-dessus)."
