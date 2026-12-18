# RiftLedger API (`lolesvida-api`)

NestJS + TypeScript backend for the League of Legends personal performance MVP.

## Stack

- NestJS 11
- Prisma 6 + PostgreSQL 16 (Docker Compose for local)
- Riot APIs: account-v1, match-v5, champion-mastery-v4, league-v4, lol-challenges-v1
- Rate-limit aware Riot client (429 + `Retry-After`), Postgres match cache by `matchId`
- Data Dragon (champion names, icons, patch version)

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

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check (includes Postgres) |
| GET | `/api/regions` | Supported platform regions |
| GET | `/api/dashboard?riotId=Name%23TAG&region=na1` | Full MVP dashboard payload |

## Persistence

- `players` — Riot ID, PUUID, region, last sync
- `match_cache` — match-v5 JSON by matchId (rate-limit friendly)
- `challenge_definitions` / `player_challenges` — app-owned challenges
- `patch_changes` — editable/seed patch catalog

## Policies

Post-game analysis only. No live-game advantage tools, no alternative MMR/ELO, no Arena augment/item winrates.

## Env

See `.env.example`. Never commit real `RIOT_API_KEY` values. Default `DATABASE_URL` targets the Compose Postgres service (`lolesvida` / `lolesvida` on `localhost:5432`).

Without `RIOT_API_KEY`, the API serves deterministic mock Riot payloads and sets `meta.dataSource: "mock"`. With a key, responses use live Riot data (`meta.dataSource: "riot"`), cache `match-v5` payloads in Postgres by `matchId`, and return structured JSON for Riot `404` / `401` / `403` / `429`.

### Analysis engine (4 modules)

- **Pool** — SR + ARAM queues only; classifies *mains*, *traps*, and *opportunities*
- **Tilt** — sessions with a `< 45 min` gap; winrate by game-in-session; stop rule
- **Challenges** — Riot official + app challenges focused on winning / playing well
- **Patch impact** — Data Dragon version × catalogued buffs/nerfs (clean fallback if unseeded)
