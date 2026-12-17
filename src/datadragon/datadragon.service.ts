import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { MOCK_CHAMPION_ID_TO_NAME } from '../riot/mock-data';

type ChampionMeta = {
  id: string;
  key: string;
  name: string;
};

@Injectable()
export class DataDragonService implements OnModuleInit {
  private readonly logger = new Logger(DataDragonService.name);
  private version = '15.6.1';
  private byKey = new Map<number, ChampionMeta>();
  private byId = new Map<string, ChampionMeta>();
  private readonly baseUrl: string;

  constructor(private readonly config: ConfigService) {
    this.baseUrl =
      this.config.get<string>('DDRAGON_BASE_URL') ??
      'https://ddragon.leagueoflegends.com';
  }

  async onModuleInit() {
    try {
      await this.refresh();
    } catch (err) {
      this.logger.warn(
        `Data Dragon refresh failed, using fallback champion map: ${String(err)}`,
      );
      this.seedFallback();
    }
  }

  private seedFallback() {
    for (const [key, name] of Object.entries(MOCK_CHAMPION_ID_TO_NAME)) {
      const meta = { id: name, key: String(key), name };
      this.byKey.set(Number(key), meta);
      this.byId.set(name.toLowerCase(), meta);
    }
  }

  async refresh() {
    const versions = await axios.get<string[]>(`${this.baseUrl}/api/versions.json`);
    this.version = versions.data[0] ?? this.version;
    const champs = await axios.get<{
      data: Record<string, ChampionMeta>;
    }>(`${this.baseUrl}/cdn/${this.version}/data/en_US/champion.json`);
    this.byKey.clear();
    this.byId.clear();
    for (const c of Object.values(champs.data.data)) {
      this.byKey.set(Number(c.key), c);
      this.byId.set(c.id.toLowerCase(), c);
      this.byId.set(c.name.toLowerCase(), c);
    }
    this.logger.log(`Data Dragon loaded patch ${this.version}`);
  }

  getPatchVersion() {
    return this.version;
  }

  championName(championId: number): string {
    return this.byKey.get(championId)?.name ?? `Champion ${championId}`;
  }

  championKey(championId: number): string {
    return this.byKey.get(championId)?.id ?? String(championId);
  }

  championIconUrl(championId: number): string {
    const key = this.championKey(championId);
    return `${this.baseUrl}/cdn/${this.version}/img/champion/${key}.png`;
  }

  resolveChampionId(nameOrId: string): string {
    const found = this.byId.get(nameOrId.toLowerCase());
    return found?.id ?? nameOrId;
  }
}
