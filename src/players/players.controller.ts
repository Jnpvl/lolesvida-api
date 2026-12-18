import {
  BadRequestException,
  Controller,
  Get,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PlayersService } from './players.service';
import { PrismaService } from '../prisma/prisma.service';
import { SUPPORTED_PLATFORMS } from '../riot/regions';

@Controller('api')
export class PlayersController {
  constructor(
    private readonly players: PlayersService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('health')
  async health() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { ok: true, service: 'leagueapp-backend', database: 'up' };
    } catch {
      throw new ServiceUnavailableException({
        ok: false,
        service: 'leagueapp-backend',
        database: 'down',
      });
    }
  }

  @Get('regions')
  regions() {
    return { regions: SUPPORTED_PLATFORMS };
  }

  @Get('dashboard')
  async dashboard(
    @Query('riotId') riotId?: string,
    @Query('region') region?: string,
  ) {
    if (!riotId?.includes('#')) {
      throw new BadRequestException('Query riotId is required (Name#TAG)');
    }
    if (!region) {
      throw new BadRequestException('Query region is required (e.g. na1)');
    }
    try {
      return await this.players.getDashboard(riotId, region);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Failed to build dashboard',
      );
    }
  }
}
