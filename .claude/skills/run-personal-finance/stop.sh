#!/usr/bin/env bash
# Stops backend (:3000) and frontend (:5173) by killing the port listeners
# (yarn does not forward SIGTERM to its child). `--db` also stops the MongoDB container
# (data is kept; `docker rm -f pf-mongo` wipes it).
set -uo pipefail

for port in 3000 5173; do
  pids="$(lsof -ti:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [ -n "$pids" ]; then kill $pids && echo "stopped :$port ($pids)"; else echo ":$port not running"; fi
done

if [ "${1:-}" = "--db" ]; then
  docker stop "${PF_MONGO_CONTAINER:-pf-mongo}" >/dev/null && echo "stopped mongo"
fi
