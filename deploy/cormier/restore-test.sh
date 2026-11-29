#!/usr/bin/env bash
# Cormier RMS — test de restauration (TEST 26) dans un conteneur PostgreSQL ISOLÉ.
# Ne touche jamais la base de production : la sauvegarde est restaurée dans un
# conteneur jetable, contrôlée (empreintes, nombre de tables, commandes), puis supprimée.
#
# Usage : deploy/cormier/restore-test.sh <fichier .tar.enc> <fichier phrase de passe>
set -euo pipefail
ENC="${1:?fichier .tar.enc}"
PASS="${2:?fichier de phrase de passe}"
WORK="$(mktemp -d)"
NAME="cormier-restore-test-$$"
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true; rm -rf "$WORK"' EXIT

if [ -r "$ENC.sha256" ]; then
  echo "$(cat "$ENC.sha256")  $ENC" | sha256sum -c - >/dev/null && echo "Empreinte du fichier chiffré : OK"
fi
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$ENC" -out "$WORK/b.tar" -pass "file:$PASS"
tar xf "$WORK/b.tar" -C "$WORK"
( cd "$WORK" && sha256sum -c SHA256SUMS ) && echo "Empreintes du contenu : OK"

docker run -d --name "$NAME" -e POSTGRES_PASSWORD=restore -e POSTGRES_DB=restore postgres:16-alpine >/dev/null
for _ in $(seq 1 30); do docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
docker cp "$WORK/db.dump" "$NAME:/tmp/db.dump"
docker exec "$NAME" pg_restore -U postgres -d restore --no-owner /tmp/db.dump
TABLES=$(docker exec "$NAME" psql -U postgres -d restore -tAc "select count(*) from information_schema.tables where table_schema='public'")
ORDERS=$(docker exec "$NAME" psql -U postgres -d restore -tAc "select count(*) from orders")
tar tzf "$WORK/uploads.tar.gz" >/dev/null && echo "Archive des fichiers : lisible"
echo "Restauration OK : $TABLES tables, $ORDERS commandes."
