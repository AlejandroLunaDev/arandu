import { Module } from '@nestjs/common';
import { CareersModule } from '../careers/careers.module.js';
import { MemoryModule } from '../memory/memory.module.js';
import { ProgressModule } from '../progress/progress.module.js';
import { HomeController } from './home.controller.js';
import { HomeRepository } from './home.repository.js';
import { HomeService } from './home.service.js';

@Module({
  imports: [CareersModule, MemoryModule, ProgressModule],
  controllers: [HomeController],
  providers: [HomeRepository, HomeService],
})
export class HomeModule {}
