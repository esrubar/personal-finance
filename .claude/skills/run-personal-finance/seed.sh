#!/usr/bin/env bash
# API smoke test + seed data: registers the dev user (ignored if it exists), logs in with the
# cookie, creates a category, one expense and one bulk expense (transactional path), then lists.
# Exits non-zero on the first failing step. Requires start.sh to have run.
set -euo pipefail

API="${PF_API_URL:-http://localhost:3000}"
USER_NAME="${PF_USER:-devuser}"
PASS="${PF_PASS:-devpass}"
JAR="$(mktemp)"; trap 'rm -f "$JAR"' EXIT
TODAY="$(date +%Y-%m-%d)"
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const o=JSON.parse(s);console.log(eval("o"+process.argv[1]))})' "$1"; }
call() { # method path [body] -> prints body, fails on HTTP >= 400
  local out code
  out="$(curl -s -w '\n%{http_code}' -b "$JAR" -c "$JAR" -X "$1" "$API$2" \
    -H 'Content-Type: application/json' ${3:+-d "$3"})"
  code="${out##*$'\n'}"; out="${out%$'\n'*}"
  if [ "$code" -ge 400 ]; then echo "FAIL $1 $2 -> $code $out" >&2; return 1; fi
  printf '%s' "$out"
}

call POST /register "{\"name\":\"$USER_NAME\",\"password\":\"$PASS\"}" >/dev/null 2>&1 \
  && echo "registered $USER_NAME" || echo "register skipped ($USER_NAME probably exists)"
call POST /login "{\"name\":\"$USER_NAME\",\"password\":\"$PASS\"}" >/dev/null && echo "login ok"

CID="$(call GET /api/categories | json '.find(c => c.name === "Comida")?._id ?? ""')"
[ -n "$CID" ] || CID="$(call POST /api/categories '{"name":"Comida","type":"expense"}' | json '._id')"
echo "category $CID"
call POST /api/expenses \
  "{\"amount\":12.5,\"category\":\"$CID\",\"description\":\"Smoke test\",\"transactionDate\":\"$TODAY\"}" \
  | json '._id' | sed 's/^/expense /'
call POST /api/expenses/create-many \
  "[{\"amount\":3,\"category\":{\"_id\":\"$CID\"},\"description\":\"Bulk\",\"transactionDate\":\"$TODAY\"}]" \
  | json '.length' | sed 's/^/bulk expenses created: /'
call GET "/api/expenses?page=1&limit=10" | json '.meta.total' | sed 's/^/expenses this month: /'
