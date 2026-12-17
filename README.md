# RiftLedger API (`lolesvida-api`)

NestJS + TypeScript backend for the League of Legends personal performance MVP.

## Stack

- NestJS 11
- Prisma 6 + SQLite (local)
- Riot APIs: account-v1, match-v5, champion-mastery-v4, league-v4, lol-challenges-v1
- Data Dragon (champion names, icons, patch version)

## Setup

```bash
cp .env.example .env
# Set RIOT_API_KEY for live data (optional — mocks work without it)
npm install
npx prisma migrate dev
npm run prisma:seed
npm run start:dev
```

Default port: `3001`.

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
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

See `.env.example`. Never commit real `RIOT_API_KEY` values.
