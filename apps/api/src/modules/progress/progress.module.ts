import { Module } from '@nestjs/common';
import { MemoryModule } from '../memory/memory.module.js';
import { ProgressController } from './progress.controller.js';
import { ProgressRepository } from './progress.repository.js';
import { ProgressService } from './progress.service.js';

@Module({
  imports: [MemoryModule],
  controllers: [ProgressController],
  providers: [ProgressRepository, ProgressService],
  exports: [ProgressService, ProgressRepository],
})
export class ProgressModule {}
