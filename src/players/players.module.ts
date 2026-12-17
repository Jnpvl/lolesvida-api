import { Module } from '@nestjs/common';
import { RiotModule } from '../riot/riot.module';
import { DataDragonModule } from '../datadragon/datadragon.module';
import { AnalysisModule } from '../analysis/analysis.module';
import { PlayersService } from './players.service';
import { PlayersController } from './players.controller';

@Module({
  imports: [RiotModule, DataDragonModule, AnalysisModule],
  controllers: [PlayersController],
  providers: [PlayersService],
})
export class PlayersModule {}
