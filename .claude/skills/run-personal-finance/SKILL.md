---
name: run-personal-finance
description: Start, run, seed and drive the Personal Finance app (Express + MongoDB backend, React/Vite frontend) locally. Use when asked to run or start the app, launch backend/frontend, seed test data, log in, take a screenshot of a page (overview, expenses, categories...), check a UI change in the real app, smoke-test the API, or stop the app.
---

Personal Finance runs as three local processes: MongoDB in Docker, the backend on `:3000` and
the frontend on `:5173`. Bring everything up with `start.sh`, create data with `seed.sh`
(which doubles as the API smoke test), and drive the UI with `driver.mjs`. The driver logs in
through the real login form, takes screenshots and reports errors.

All paths are relative to the repo root. Verified on macOS (Apple Silicon) with Docker Desktop.

## Prerequisites

- Docker running (`docker info` works). The `mongo:7` image is pulled the first time.
- Node 24 + yarn 1 (`node -v`, `yarn -v`).
- Google Chrome installed (the driver uses it headless; no Playwright browser download).
- `playwright-core`, installed once **outside the repo** so project dependencies stay untouched:

```bash
npm install --prefix ~/.cache/run-personal-finance playwright-core@1
```

## Run (agent path)

```bash
.claude/skills/run-personal-finance/start.sh
.claude/skills/run-personal-finance/seed.sh
node .claude/skills/run-personal-finance/driver.mjs /overview /expenses /categories
```

- `start.sh` does four things, and is safe to re-run because it skips whatever is already up:
  - creates or starts the `pf-mongo` container as replica set `rs0`;
  - installs `node_modules` if they are missing;
  - starts the backend and the frontend in the background;
  - polls until everything answers.

  Logs go to `/tmp/pf-logs/backend.log` and `/tmp/pf-logs/frontend.log`. It takes about 6 s
  when the image is cached.
- `seed.sh` registers `devuser`/`devpass` (skipped if the user exists), logs in, reuses or creates
  the `Comida` category, then creates 1 expense plus 1 bulk expense (the transactional
  `create-many` path). It exits non-zero on any HTTP >= 400.
- `driver.mjs <route...>` logs in through the UI and writes one full-page screenshot per route
  to `/tmp/pf-shots/<route>.png`. **Open the PNG and look at it.** It prints `no errors` and
  exits 0, or prints `ERRORS:` (console errors, page exceptions, HTTP >= 400 after login) and
  exits 1.

| env var | default | purpose |
|---|---|---|
| `PF_USER` / `PF_PASS` | `devuser` / `devpass` | credentials for `seed.sh` and `driver.mjs` |
| `SHOTS_DIR` | `/tmp/pf-shots` | screenshot folder |
| `HEADED=1` | off | show the Chrome window |
| `PF_LOG_DIR` | `/tmp/pf-logs` | server logs |

Routes worth shooting: `/overview`, `/monthly-plan`, `/incomes`, `/expenses`, `/saving-plans`,
`/categories`, `/category-budgets`, `/upload-transactions` (full list in `frontend/src/App.tsx`).

API by hand (cookie auth):

```bash
curl -s -c /tmp/pfj -X POST localhost:3000/login -H 'Content-Type: application/json' -d '{"name":"devuser","password":"devpass"}'
curl -s -b /tmp/pfj localhost:3000/api/categories
```

Stop:

```bash
.claude/skills/run-personal-finance/stop.sh        # backend + frontend
.claude/skills/run-personal-finance/stop.sh --db   # also stop MongoDB (data kept)
docker rm -f pf-mongo                              # wipe local data
```

## Prod data in the local database

`pull-prod.sh` copies the production database (Atlas) into `personal-finance-dev` in the
`pf-mongo` container. It only reads prod, and **replaces** the local collections. The user runs it
in their own terminal, because the URI carries a password: never ask for it or read it from `.env`.

```bash
PF_PROD_URI='mongodb+srv://<read-only user>:<password>@<cluster host>' PF_PROD_DB='<prod db>' \
  .claude/skills/run-personal-finance/pull-prod.sh
```

- Needs `pf-mongo` to exist (run `start.sh` once), an Atlas user with the `read` role on the prod
  database, and the current IP allowed in Atlas under Network Access.
- It ends by printing the document count of each local collection.
- Users are copied too, so log in with the prod app credentials. `devuser` disappears: run
  `seed.sh` to recreate it, or set `PF_USER`/`PF_PASS`.
- The container then holds real personal data. Wipe it with `docker rm -f -v pf-mongo`: without
  `-v` the data volume stays on disk.

## Run (human path)

`yarn dev` at the root starts both packages with `concurrently` and blocks. It does **not**
start MongoDB, and it reads the `.env` files, which may point at the real database. Prefer
`start.sh`.

## Test

The project has no automated test suite yet. Type-checks, both of which pass:

```bash
yarn --cwd frontend build
cd backend-node && npx tsc --noEmit -p .
```

## Gotchas

- **The real `.env` files are never used.** `start.sh` exports `MONGODB_URI`, `JWT_SECRET` and
  `VITE_API_URL`, and neither dotenv nor Vite overrides existing env vars, so the app always
  talks to the local MongoDB. Never start the backend by hand without those vars: the main
  checkout has a `backend-node/.env` with the real URI, and `config/db.ts` prints the URI to
  the log.
- **MongoDB must be a replica set.** `createExpenses` and others use `session.withTransaction`,
  which a standalone `mongod` rejects. That is why the container runs with `--replSet rs0` and
  the URI has `replicaSet=rs0&directConnection=true`.
- **`start.sh` reuses whatever is already listening on 3000/5173.** If another backend is on
  `:3000`, for example from another worktree or from `yarn dev` with the real `.env`, the
  driver will hit it. Check with `lsof -nP -iTCP:3000 -sTCP:LISTEN` and run `stop.sh` first.
- **Stop by port, not by PID.** `yarn` does not forward SIGTERM to the `tsx` or `vite` child it
  spawned, which is why `stop.sh` kills the listener of each port.
- **Background launches redirect the whole subshell.** In `start.sh` the form
  `( cd … && exec nohup yarn … ) >log 2>&1 </dev/null &` is deliberate. With
  `(cd … && nohup yarn … >log &)`, the forked shell keeps the caller's stdout open, and
  `start.sh | tail` hangs forever.
- **Expected noise the driver ignores:**
  - On the login page, `GET /api/auth/me` returns 401 before you log in.
  - antd logs deprecation `Warning: ...` lines through `console.error`, and also warns that
    React 19 is unsupported.
- **The header shows "Invitado" even when logged in.** This is an existing app behaviour, not a
  login failure. A successful login lands on `/overview`.
- **`seed.sh` is cumulative.** Every run adds 2 more expenses this month, so totals grow. For a
  clean slate, run `docker rm -f pf-mongo` and then `start.sh`.
- **Health check is `GET /test`.** It is defined in both `index.ts` and `app.ts`, and the
  `app.ts` one (a JSON message) wins.
- **Plan mode.** `.claude/settings.json` defaults sessions to plan mode, so these scripts only
  run after the plan is approved.

## Troubleshooting

- **`login failed for "devuser" (did you run seed.sh?)`.** The user doesn't exist or the
  password is wrong. The driver saved `/tmp/pf-shots/login_failed.png`. Run `seed.sh`, or set
  `PF_USER`/`PF_PASS`.
- **`TIMEOUT waiting for ...`.** Read `/tmp/pf-logs/backend.log` or `frontend.log`. Check
  that Docker is running for the mongo steps.
