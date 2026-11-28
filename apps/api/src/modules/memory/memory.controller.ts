import type {
  AranduMemory,
  Conversations,
  MemorySwitch,
} from '@arandu/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { z } from 'zod';
import { UserId } from '../auth/user-id.decorator.js';
import { MemoryService } from './memory.service.js';
import { param } from '../../core/http/params.js';
import { factNotFound } from './memory.errors.js';

@Controller('arandu/memory')
export class MemoryController {
  constructor(private readonly memory: MemoryService) {}

  /** Everything Arandu remembers about the person, so they can see it (§5 transparency). */
  @SkipThrottle({ burst: true, daily: true })
  @Get()
  read(@UserId() userId: string): Promise<AranduMemory> {
    return this.memory.read(userId);
  }

  /** Settings: Arandu's memory on or off. Off, it stops learning and recalling; nothing already kept is deleted. */
  @Patch()
  setEnabled(
    @UserId() userId: string,
    @Body({ schema: z.object({ enabled: z.boolean() }).strict() })
    body: MemorySwitch,
  ): Promise<AranduMemory> {
    return this.memory.setEnabled(userId, body.enabled);
  }

  /** S2: the conversations with Arandu as text, newest first. */
  @SkipThrottle({ burst: true, daily: true })
  @Get('conversations')
  conversations(@UserId() userId: string): Promise<Conversations> {
    return this.memory.conversations(userId);
  }

  /** The person deletes one thing Arandu remembers (K5). */
  @Delete('facts/:id')
  @HttpCode(204)
  deleteFact(
    @UserId() userId: string,
    @Param(
      'id',
      param(
        z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
        factNotFound,
      ),
    )
    id: number,
  ): Promise<void> {
    return this.memory.deleteFact(userId, id);
  }

  /** Arandu forgets the person and everything starts again from the onboarding. */
  @Delete()
  @HttpCode(204)
  forget(@UserId() userId: string): Promise<void> {
    return this.memory.forget(userId);
  }
}
