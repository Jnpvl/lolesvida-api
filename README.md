# RiftLedger API (`lolesvida-api`)

NestJS + TypeScript backend for the League of Legends personal performance MVP.

## Stack

- NestJS 11
- Prisma 6 + PostgreSQL 16 (Docker Compose for local)
- Riot APIs: account-v1, match-v5, champion-mastery-v4, league-v4, lol-challenges-v1
- Rate-limit aware Riot client (429 + `Retry-After`), Postgres match cache by `matchId`
- Data Dragon (champion names, icons, patch version)

## Architecture

```
Next.js UI (NEXT_PUBLIC_API_URL) ──HTTP──► NestJS API (:3001)
                                              │ CORS_ORIGINS
                                              ├─ RiotService (limiter + retries + mocks)
                                              ├─ MatchCacheService (Postgres by matchId)
                                              ├─ DataDragonService (versions + champion icons → Postgres)
                                              ├─ Analysis modules (Pool / Tilt / Challenges / Patch)
                                              └─ Prisma ──► PostgreSQL 16 (Docker Compose)
```

- **Ingress:** `GET /api/dashboard` builds the MVP payload for a Riot ID + region.
- **Riot edge:** `RiotService` calls regional/platform hosts; without `RIOT_API_KEY` it serves deterministic mocks and sets `meta.dataSource: "mock"`.
- **Persistence:** Prisma models for players, match cache, app challenges, and patch catalog.
- **Analysis:** Summoner's Rift + ARAM queues only (`420/440/400/430/450`). Arena and other modes are ignored.

## PostgreSQL cache strategy

| Store | Key / scope | Purpose |
|-------|-------------|---------|
| `match_cache` | unique `matchId` | Persist full match-v5 JSON so repeat dashboard loads skip redundant match-v5 GETs |
| `ddragon_cache` | id=`current` | Latest Data Dragon version from `versions.json` |
| `champion_cache` | champion numeric `key` | Champion id/name/icon filename for icon URLs |
| In-memory TTL | account / mastery / league / challenges | Short-lived profile cache (`RIOT_PROFILE_TTL_SECONDS`, default 300s) |
| `players` | riotId + region | Sync metadata + `lastSync` |
| `player_challenges` | player + definition | App challenge progress |

Match payloads are upserted after each live fetch. A second request for the same Riot ID reports `meta.matchCache.hits` for already-stored matches.

## Riot rate limits

- Local sliding-window limiter (~18 req/s and ~95 / 2 min) ahead of Riot Dev Key budgets.
- On HTTP `429`, the client reads `Retry-After` (seconds or HTTP-date), waits with controlled backoff, and retries up to `RIOT_MAX_RETRIES` (default 3).
- Structured JSON errors for Riot `404` / `401` / `403` / `429` (no process crash).
- Prefer Postgres match cache + profile TTL to stay under platform limits during iterative UI use.

## Setup

```bash
cp .env.example .env
# Set RIOT_API_KEY for live data (optional — mocks work without it)

# Start local PostgreSQL 16
docker compose up -d

npm install
npx prisma migrate dev
npm run prisma:seed
npm run start:dev
```

Default port: `3001`. Health: `GET http://localhost:3001/api/health` (checks Postgres connectivity).

On boot the API validates required env (`DATABASE_URL`, valid `PORT`, non-empty `CORS_ORIGINS`) and refuses to start if they are missing or invalid.

## Connect the Next.js frontend (`leagueapp/frontend`)

1. Backend `.env` — allow the UI origin(s):

```bash
CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173,http://localhost:3000
```

2. Frontend `.env.local` (from `frontend/.env.example`) — point at this API:

```bash
NEXT_PUBLIC_API_URL=http://127.0.0.1:3001
```

3. Run API on `:3001`, then UI (`npx next dev -H 127.0.0.1 -p 5173`). All browser fetches go through `NEXT_PUBLIC_API_URL` (no hardcoded API host in app code).

Legacy `CORS_ORIGIN` still works if `CORS_ORIGINS` is unset.

## Docker (backend image)

Multi-stage `Dockerfile` builds a production Nest image (Prisma client generated at build time). **Do not deploy** without Juan Pablo's explicit OK.

```bash
docker build -t lolesvida-api .
# Example local run (Postgres must be reachable from the container):
# docker run --rm -p 3001:3001 --env-file .env lolesvida-api
```

Required at runtime: `DATABASE_URL`, `CORS_ORIGINS` (or `CORS_ORIGIN`). `PORT` defaults to `3001`.

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check (includes Postgres) |
| GET | `/api/regions` | Supported platform regions |
| GET | `/api/dashboard?riotId=Name%23TAG&region=na1` | Full MVP dashboard payload |
| POST | `/api/summoner/:region/:gameName/:tagLine/refresh` | Incremental match refresh + per-Riot-ID cooldown |

Refresh returns `lastUpdatedAt`, `nextRefreshAt`, and `newMatchesAdded`. Inside the cooldown (`REFRESH_COOLDOWN_SECONDS`, default 120) it skips match-v5 downloads. After the cooldown it only fetches `matchId`s missing from Postgres.

## Persistence

- `players` — Riot ID, PUUID, region, last sync
- `match_cache` — match-v5 JSON by matchId (rate-limit friendly)
- `ddragon_cache` / `champion_cache` — Data Dragon version + champion icons
- `challenge_definitions` / `player_challenges` — app-owned challenges
- `patch_changes` — editable/seed patch catalog

## Data Dragon + patch catalog

On API boot, `DataDragonService` fetches the latest `versions.json` + `champion.json`, stores them in Postgres, and builds champion icon URLs under `cdn/<version>/img/champion/…`. If Riot CDN is unreachable, it restores the last sync from Postgres (then a static name map).

```bash
# Refresh version + champion rows without starting Nest
npm run ddragon:sync

# Load / replace Spanish (or any locale) notes for one patch — no business-code edits
npm run patch:import -- catalog/patches/16.24.es.json
```

Editable catalogs live under `catalog/patches/*.json`. When Data Dragon is ahead of the catalog, patch impact returns `catalogStatus: "fallback"` plus a clear Spanish notice instead of inventing notes.

## Policies (Riot compliance)

Post-game analysis only. **No** live-game advantage tools, **no** alternative MMR/ELO, **no** Arena augment/item winrates.

Legal pages and `/riot.txt` domain verification live on the Next.js frontend. Do not register an app in the Riot Developer Portal without Juan Pablo's explicit OK.

### Analysis engine (4 modules)

- **Pool** — SR + ARAM queues only; classifies *mains*, *traps*, and *opportunities*
- **Tilt** — sessions with a `< 45 min` gap; winrate by game-in-session; stop rule
- **Challenges** — Riot official + app challenges focused on winning / playing well
- **Patch impact** — Data Dragon version × catalogued buffs/nerfs (clean fallback if unseeded)

## CI

GitHub Actions (`.github/workflows/ci.yml`) on `push`/`pull_request` to `main`:

1. Postgres 16 service  
2. `npm ci` → `prisma generate` → `migrate deploy` → seed → `npm run build` → `npm test` → `npm run test:e2e`  

No `RIOT_API_KEY` in CI (mock Riot). No auto-deploy / auto-merge.

Local e2e (Compose Postgres must be up):

```bash
npm run test:e2e
```

## Env

See `.env.example`. Never commit real `RIOT_API_KEY` values. Default `DATABASE_URL` targets the Compose Postgres service (`lolesvida` / `lolesvida` on `localhost:5432`).

| Variable | Required | Notes |
|----------|----------|--------|
| `DATABASE_URL` | yes | Postgres connection string |
| `PORT` | no | Default `3001` |
| `CORS_ORIGINS` | yes* | Comma-separated browser origins (*defaults to local Next ports if unset) |
| `CORS_ORIGIN` | no | Legacy single/multi-origin alias |
| `RIOT_API_KEY` | no | Live Riot data when set |

Without `RIOT_API_KEY`, the API serves deterministic mock Riot payloads and sets `meta.dataSource: "mock"`. With a key, responses use live Riot data (`meta.dataSource: "riot"`), cache `match-v5` payloads in Postgres by `matchId`, and return structured JSON for Riot `404` / `401` / `403` / `429`.
