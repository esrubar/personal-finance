#!/usr/bin/env bash
# Starts MongoDB (Docker, replica set), backend (:3000) and frontend (:5173) in the background
# against a LOCAL database, then waits until all three answer. Safe to re-run: skips what is up.
# Run from the repo root.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
LOG_DIR="${PF_LOG_DIR:-/tmp/pf-logs}"
MONGO_CONTAINER="${PF_MONGO_CONTAINER:-pf-mongo}"
mkdir -p "$LOG_DIR"

# Local values on purpose: env vars beat .env (dotenv and Vite never override them), so the
# real MONGODB_URI / VITE_API_URL in backend-node/.env and frontend/.env are never used.
export MONGODB_URI="${PF_MONGODB_URI:-mongodb://localhost:27017/personal-finance-dev?replicaSet=rs0&directConnection=true}"
export JWT_SECRET="${PF_JWT_SECRET:-dev-secret}"
export NEXT_PUBLIC_PORT=3000
export NODE_ENV=development
unset VERCEL || true

listening() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }
wait_for() { # name, command
  for _ in $(seq 1 60); do eval "$2" >/dev/null 2>&1 && { echo "ok: $1"; return 0; }; sleep 1; done
  echo "TIMEOUT waiting for $1 (logs in $LOG_DIR)" >&2; return 1
}

# 1. MongoDB as a single-node replica set (expense services use transactions).
if docker ps --format '{{.Names}}' | grep -qx "$MONGO_CONTAINER"; then
  echo "mongo: already running"
elif docker ps -a --format '{{.Names}}' | grep -qx "$MONGO_CONTAINER"; then
  docker start "$MONGO_CONTAINER" >/dev/null
else
  docker run -d --name "$MONGO_CONTAINER" -p 27017:27017 mongo:7 --replSet rs0 --bind_ip_all >/dev/null
fi
wait_for "mongo ping" "docker exec $MONGO_CONTAINER mongosh --quiet --eval 'db.runCommand({ping:1}).ok' | grep -q 1"
docker exec "$MONGO_CONTAINER" mongosh --quiet --eval \
  'try { rs.status().ok } catch (e) { rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]}).ok }' >/dev/null
wait_for "mongo PRIMARY" "docker exec $MONGO_CONTAINER mongosh --quiet --eval 'rs.status().members[0].stateStr' | grep -q PRIMARY"

# 2. Dependencies (only if missing).
for pkg in backend-node frontend; do
  [ -d "$ROOT/$pkg/node_modules" ] || yarn --cwd "$ROOT/$pkg" install --frozen-lockfile
done

# 3. Backend.
if listening 3000; then echo "backend: port 3000 already in use, not starting"; else
  # Redirect the whole subshell (not just yarn), or the forked shell keeps the caller's stdout
  # open and `start.sh | tail` never returns.
  (cd "$ROOT/backend-node" && exec nohup yarn start) >"$LOG_DIR/backend.log" 2>&1 </dev/null &
fi
wait_for "backend http://localhost:3000" "curl -sf http://localhost:3000/test"
wait_for "backend MongoDB Connected" "grep -q 'MongoDB Connected' '$LOG_DIR/backend.log'" || true

# 4. Frontend.
if listening 5173; then echo "frontend: port 5173 already in use, not starting"; else
  (cd "$ROOT/frontend" && VITE_API_URL=http://localhost:3000 \
    exec nohup yarn dev --port 5173 --strictPort) >"$LOG_DIR/frontend.log" 2>&1 </dev/null &
fi
wait_for "frontend http://localhost:5173" "curl -sf http://localhost:5173"

echo "ready. logs: $LOG_DIR/backend.log $LOG_DIR/frontend.log"
