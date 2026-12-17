import { Module } from '@nestjs/common';
import { DataDragonService } from './datadragon.service';

@Module({
  providers: [DataDragonService],
  exports: [DataDragonService],
})
export class DataDragonModule {}
