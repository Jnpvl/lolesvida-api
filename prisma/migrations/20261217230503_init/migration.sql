-- CreateTable
CREATE TABLE "players" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "riotId" TEXT NOT NULL,
    "gameName" TEXT NOT NULL,
    "tagLine" TEXT NOT NULL,
    "puuid" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "lastSync" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "match_cache" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "queueId" INTEGER,
    "gameCreation" BIGINT,
    "gameDuration" INTEGER,
    "mapId" INTEGER,
    "payload" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "challenge_definitions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'app',
    "metricKey" TEXT NOT NULL,
    "targetValue" REAL NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'count',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "player_challenges" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "playerId" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "progress" REAL NOT NULL DEFAULT 0,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "lastEvalAt" DATETIME,
    "metaJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "player_challenges_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "players" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "player_challenges_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "challenge_definitions" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "patch_changes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "patchVersion" TEXT NOT NULL,
    "championId" TEXT NOT NULL,
    "championName" TEXT NOT NULL,
    "changeType" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "detail" TEXT,
    "source" TEXT NOT NULL DEFAULT 'seed',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "players_riotId_region_key" ON "players"("riotId", "region");

-- CreateIndex
CREATE UNIQUE INDEX "players_puuid_region_key" ON "players"("puuid", "region");

-- CreateIndex
CREATE UNIQUE INDEX "match_cache_matchId_key" ON "match_cache"("matchId");

-- CreateIndex
CREATE INDEX "match_cache_region_idx" ON "match_cache"("region");

-- CreateIndex
CREATE UNIQUE INDEX "challenge_definitions_slug_key" ON "challenge_definitions"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "player_challenges_playerId_challengeId_key" ON "player_challenges"("playerId", "challengeId");

-- CreateIndex
CREATE INDEX "patch_changes_patchVersion_idx" ON "patch_changes"("patchVersion");

-- CreateIndex
CREATE INDEX "patch_changes_championId_idx" ON "patch_changes"("championId");
