import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { PrismaService } from '../prisma/prisma.service';
import { MOCK_CHAMPION_ID_TO_NAME } from '../riot/mock-data';

type ChampionMeta = {
  id: string;
  key: string;
  name: string;
  image?: { full?: string };
};

@Injectable()
export class DataDragonService implements OnModuleInit {
  private readonly logger = new Logger(DataDragonService.name);
  private version = '15.6.1';
  private byKey = new Map<number, ChampionMeta>();
  private byId = new Map<string, ChampionMeta>();
  private readonly baseUrl: string;
  private syncedAt: Date | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.baseUrl =
      this.config.get<string>('DDRAGON_BASE_URL') ??
      'https://ddragon.leagueoflegends.com';
  }

  async onModuleInit() {
    try {
      await this.refresh();
    } catch (err) {
      this.logger.warn(
        `Data Dragon live refresh failed (${String(err)}); trying Postgres cache`,
      );
      const loaded = await this.loadFromPostgres();
      if (!loaded) {
        this.logger.warn('No Postgres Data Dragon cache; using static fallback map');
        this.seedFallback();
      }
    }
  }

  private seedFallback() {
    for (const [key, name] of Object.entries(MOCK_CHAMPION_ID_TO_NAME)) {
      const meta = { id: name, key: String(key), name };
      this.byKey.set(Number(key), meta);
      this.byId.set(name.toLowerCase(), meta);
    }
  }

  /** Fetch latest versions.json + champion.json and persist to PostgreSQL. */
  async refresh() {
    const versions = await axios.get<string[]>(
      `${this.baseUrl}/api/versions.json`,
    );
    this.version = versions.data[0] ?? this.version;
    const champs = await axios.get<{
      data: Record<string, ChampionMeta>;
    }>(`${this.baseUrl}/cdn/${this.version}/data/en_US/champion.json`);

    this.byKey.clear();
    this.byId.clear();
    const rows: Array<{
      key: number;
      id: string;
      name: string;
      imageFull: string;
      version: string;
    }> = [];

    for (const c of Object.values(champs.data.data)) {
      this.byKey.set(Number(c.key), c);
      this.byId.set(c.id.toLowerCase(), c);
      this.byId.set(c.name.toLowerCase(), c);
      rows.push({
        key: Number(c.key),
        id: c.id,
        name: c.name,
        imageFull: c.image?.full ?? `${c.id}.png`,
        version: this.version,
      });
    }

    await this.persistToPostgres(rows);
    this.syncedAt = new Date();
    this.logger.log(
      `Data Dragon loaded patch ${this.version} (${rows.length} champions) → Postgres`,
    );
  }

  private async persistToPostgres(
    rows: Array<{
      key: number;
      id: string;
      name: string;
      imageFull: string;
      version: string;
    }>,
  ) {
    await this.prisma.dataDragonCache.upsert({
      where: { id: 'current' },
      create: { id: 'current', version: this.version, syncedAt: new Date() },
      update: { version: this.version, syncedAt: new Date() },
    });

    // Replace champion rows for this sync (simple full refresh).
    await this.prisma.$transaction([
      this.prisma.championCache.deleteMany({}),
      this.prisma.championCache.createMany({ data: rows }),
    ]);
  }

  private async loadFromPostgres(): Promise<boolean> {
    const cache = await this.prisma.dataDragonCache.findUnique({
      where: { id: 'current' },
    });
    const champs = await this.prisma.championCache.findMany();
    if (!cache || champs.length === 0) return false;

    this.version = cache.version;
    this.syncedAt = cache.syncedAt;
    this.byKey.clear();
    this.byId.clear();
    for (const c of champs) {
      const meta: ChampionMeta = {
        id: c.id,
        key: String(c.key),
        name: c.name,
        image: { full: c.imageFull },
      };
      this.byKey.set(c.key, meta);
      this.byId.set(c.id.toLowerCase(), meta);
      this.byId.set(c.name.toLowerCase(), meta);
    }
    this.logger.log(
      `Data Dragon restored from Postgres patch ${this.version} (${champs.length} champions)`,
    );
    return true;
  }

  getPatchVersion() {
    return this.version;
  }

  getSyncedAt() {
    return this.syncedAt;
  }

  championName(championId: number): string {
    return this.byKey.get(championId)?.name ?? `Champion ${championId}`;
  }

  championKey(championId: number): string {
    return this.byKey.get(championId)?.id ?? String(championId);
  }

  championIconUrl(championId: number): string {
    const meta = this.byKey.get(championId);
    const file = meta?.image?.full ?? `${this.championKey(championId)}.png`;
    return `${this.baseUrl}/cdn/${this.version}/img/champion/${file}`;
  }

  resolveChampionId(nameOrId: string): string {
    const found = this.byId.get(nameOrId.toLowerCase());
    return found?.id ?? nameOrId;
  }

  status() {
    return {
      version: this.version,
      syncedAt: this.syncedAt?.toISOString() ?? null,
      championCount: this.byKey.size,
      sampleIconUrl: this.championIconUrl(
        this.byKey.keys().next().value ?? 103,
      ),
    };
  }
}
