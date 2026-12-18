-- CreateTable
CREATE TABLE "ddragon_cache" (
    "id" TEXT NOT NULL DEFAULT 'current',
    "version" TEXT NOT NULL,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ddragon_cache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "champion_cache" (
    "key" INTEGER NOT NULL,
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "imageFull" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "champion_cache_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "champion_cache_id_idx" ON "champion_cache"("id");
