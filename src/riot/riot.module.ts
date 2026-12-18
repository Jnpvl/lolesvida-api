import { Module } from '@nestjs/common';
import { RiotService } from './riot.service';
import { MatchCacheService } from './match-cache.service';

@Module({
  providers: [RiotService, MatchCacheService],
  exports: [RiotService, MatchCacheService],
})
export class RiotModule {}
