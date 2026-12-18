import {
  BadRequestException,
  Controller,
  Get,
  HttpException,
  Param,
  Post,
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

  @Post('summoner/:region/:gameName/:tagLine/refresh')
  async refresh(
    @Param('region') region: string,
    @Param('gameName') gameName: string,
    @Param('tagLine') tagLine: string,
  ) {
    try {
      return await this.players.refreshSummoner(region, gameName, tagLine);
    } catch (err) {
      if (err instanceof HttpException) {
        throw err;
      }
      throw new BadRequestException({
        error: 'refresh_failed',
        message:
          err instanceof Error ? err.message : 'Failed to refresh summoner',
        statusCode: 400,
      });
    }
  }

  @Get('dashboard')
  async dashboard(
    @Query('riotId') riotId?: string,
    @Query('region') region?: string,
  ) {
    if (!riotId?.includes('#')) {
      throw new BadRequestException({
        error: 'invalid_riot_id',
        message: 'Query riotId is required (Name#TAG)',
        statusCode: 400,
      });
    }
    if (!region) {
      throw new BadRequestException({
        error: 'invalid_region',
        message: 'Query region is required (e.g. na1)',
        statusCode: 400,
      });
    }
    try {
      return await this.players.getDashboard(riotId, region);
    } catch (err) {
      if (err instanceof HttpException) {
        throw err;
      }
      throw new BadRequestException({
        error: 'dashboard_failed',
        message:
          err instanceof Error ? err.message : 'Failed to build dashboard',
        statusCode: 400,
      });
    }
  }
}
