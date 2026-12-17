import { Module } from '@nestjs/common';
import { DataDragonModule } from '../datadragon/datadragon.module';
import { PoolService } from './pool.service';
import { TiltService } from './tilt.service';
import { ChallengesService } from './challenges.service';
import { PatchService } from './patch.service';

@Module({
  imports: [DataDragonModule],
  providers: [PoolService, TiltService, ChallengesService, PatchService],
  exports: [PoolService, TiltService, ChallengesService, PatchService],
})
export class AnalysisModule {}
