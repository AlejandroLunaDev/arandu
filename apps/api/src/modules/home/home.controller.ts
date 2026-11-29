import type { HomeChatReply, HomeChatRequest } from '@arandu/contracts';
import { Body, Controller, Delete, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { UserId } from '../auth/user-id.decorator.js';
import { MemoryService } from '../memory/memory.service.js';
import { message } from '../memory/message.schema.js';
import { HomeService } from './home.service.js';

// A greeting opens a new session, so it never carries one.
const homeRequest = z
  .object({ sessionId: z.uuid().optional(), message: message.optional() })
  .strict()
  .refine((r) => r.message !== undefined || r.sessionId === undefined, {
    message: 'A session goes on with a message',
  });

@Controller('arandu/home')
export class HomeController {
  constructor(
    private readonly home: HomeService,
    private readonly memory: MemoryService,
  ) {}

  /** Without a message, Arandu greets the person in a new session; with one, it answers. */
  @Post()
  @HttpCode(200)
  answer(
    @UserId() userId: string,
    @Body({ schema: homeRequest }) body: HomeChatRequest,
  ): Promise<HomeChatReply> {
    return this.home.answer(userId, body);
  }

  /** Deletes the person's home talks; what Arandu learned from them stays in its memory (#199). */
  @Delete('conversations')
  @HttpCode(204)
  deleteConversations(@UserId() userId: string): Promise<void> {
    return this.memory.deleteHomeChats(userId);
  }
}
