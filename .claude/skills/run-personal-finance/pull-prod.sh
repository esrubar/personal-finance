#!/usr/bin/env bash
# Copies the production database (Atlas) into the LOCAL Docker MongoDB (pf-mongo), replacing
# the local `personal-finance-dev` database. Prod is only read (mongodump); the restore target
# is hard-wired to localhost inside the container, never Atlas.
#
# Usage (use a read-only Atlas user; the URI is never stored or printed):
#   PF_PROD_URI='mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net' PF_PROD_DB='<prod db>' \
#     .claude/skills/run-personal-finance/pull-prod.sh
set -euo pipefail

MONGO_CONTAINER="${PF_MONGO_CONTAINER:-pf-mongo}"
LOCAL_DB="${PF_LOCAL_DB:-personal-finance-dev}"
LOCAL_URI="mongodb://localhost:27017/?replicaSet=rs0&directConnection=true"

: "${PF_PROD_URI:?Falta PF_PROD_URI (URI de Atlas con un usuario de solo lectura)}"
: "${PF_PROD_DB:?Falta PF_PROD_DB (nombre de la base de datos de prod)}"
[[ "$PF_PROD_DB" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "PF_PROD_DB no es un nombre válido" >&2; exit 1; }
[[ "$PF_PROD_URI" == mongodb* ]] || { echo "PF_PROD_URI debe empezar por mongodb:// o mongodb+srv://" >&2; exit 1; }

# The local MongoDB must be up (start.sh creates it as a replica set).
if ! docker ps --format '{{.Names}}' | grep -qx "$MONGO_CONTAINER"; then
  if docker ps -a --format '{{.Names}}' | grep -qx "$MONGO_CONTAINER"; then
    docker start "$MONGO_CONTAINER" >/dev/null
    sleep 3
  else
    echo "No existe el contenedor $MONGO_CONTAINER: ejecuta antes start.sh" >&2
    exit 1
  fi
fi

echo "Copiando $PF_PROD_DB (prod) -> $LOCAL_DB (local, se reemplaza)..."
# `-e PF_PROD_URI` without a value forwards it from this shell, so the URI never appears in
# the host's process list or in this script's output.
docker exec -e PF_PROD_URI -e PF_PROD_DB "$MONGO_CONTAINER" sh -c \
  'mongodump --quiet --uri "$PF_PROD_URI" --db "$PF_PROD_DB" --archive --gzip' \
  | docker exec -i "$MONGO_CONTAINER" mongorestore --quiet --uri "$LOCAL_URI" \
    --archive --gzip --drop --nsFrom "$PF_PROD_DB.*" --nsTo "$LOCAL_DB.*"

echo "Documentos por colección en $LOCAL_DB:"
docker exec "$MONGO_CONTAINER" mongosh --quiet "mongodb://localhost:27017/$LOCAL_DB?directConnection=true" --eval \
  'db.getCollectionNames().sort().forEach(c => print("  " + c + ": " + db.getCollection(c).countDocuments()))'
