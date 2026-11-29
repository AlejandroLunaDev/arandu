import { Module } from '@nestjs/common';
import { MemoryModule } from '../memory/memory.module.js';
import { ProgressModule } from '../progress/progress.module.js';
import { CardTalkService } from './card-talk.service.js';
import { PathsController } from './paths.controller.js';
import { PathsRepository } from './paths.repository.js';
import { ChaptersService } from './chapters.service.js';

@Module({
  imports: [MemoryModule, ProgressModule],
  controllers: [PathsController],
  providers: [PathsRepository, ChaptersService, CardTalkService],
  exports: [PathsRepository],
})
export class PathsModule {}
