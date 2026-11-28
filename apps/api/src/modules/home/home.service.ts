import type {
  ChatMessage,
  HomeChatReply,
  HomeChatRequest,
} from '@arandu/contracts';
import { AiService } from '@nestjs/ai';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  blocksMessage,
  isAbusive,
  SAFE_REPLY,
} from '../arandu/arandu.safety.js';
import { RECENT_MESSAGES } from '../career-chat/career-chat.service.js';
import type { Recalled } from '../memory/memory.repository.js';
import { MemoryService } from '../memory/memory.service.js';
import { RecallService } from '../memory/recall.service.js';
import { ProgressRepository } from '../progress/progress.repository.js';
import { homeInstructions } from './home.prompt.js';
import { HomeRepository } from './home.repository.js';

// The reply last, so the model reads what the person told about the experience before it writes.
const homeTurn = z.object({
  difficulty: z.enum(['facil', 'justo', 'dificil']).nullable(),
  variety: z.enum(['pouca', 'boa']).nullable(),
  liking: z.enum(['gosta', 'neutro', 'nao_gosta']).nullable(),
  quote: z.string().max(300).nullable(),
  reply: z.string().min(1),
});

/** Arandu on the home: a greeting with what the person lived lately, then a talk that also gives the team feedback. */
@Injectable()
export class HomeService {
  constructor(
    private readonly ai: AiService,
    private readonly home: HomeRepository,
    private readonly memory: MemoryService,
    private readonly recall: RecallService,
    private readonly progress: ProgressRepository,
  ) {}

  async answer(
    userId: string,
    { sessionId, message }: HomeChatRequest,
  ): Promise<HomeChatReply> {
    if (message === undefined) return this.greet(userId);
    const history = sessionId
      ? await this.memory.history(
          userId,
          sessionId,
          'home',
          RECENT_MESSAGES - 1,
        )
      : [];
    const id = sessionId ?? (await this.memory.openSession(userId, 'home'));
    // After history, which checks the session is theirs; nothing is recorded.
    if (blocksMessage(message)) return { sessionId: id, reply: SAFE_REPLY };

    const said: ChatMessage = { role: 'user', content: message };
    const greeting =
      history[0]?.role === 'assistant' ? history[0].content : null;
    const messages = [...history, said];
    // The conversation starts on the person's turn: the greeting reaches the model through the instructions.
    while (messages[0]?.role === 'assistant') messages.shift();
    const { object } = await this.ai.generateObject({
      label: 'arandu-home',
      schema: homeTurn,
      instructions: homeInstructions(
        await this.context(userId, greeting, message),
      ),
      messages,
      maxOutputTokens: 500,
    });
    const { reply: text, quote, ...feedback } = object;
    const safe = !isAbusive(text);
    const reply = safe ? text : SAFE_REPLY;
    if (safe)
      await this.home.saveFeedback(id, userId, {
        ...feedback,
        quote: quote?.trim() || null,
      });
    await this.memory.record(id, [said, { role: 'assistant', content: reply }]);
    return { sessionId: id, reply };
  }

  /** Opens a new session with Arandu's greeting. */
  private async greet(userId: string): Promise<HomeChatReply> {
    const id = await this.memory.openSession(userId, 'home');
    const { text } = await this.ai.generateText({
      label: 'arandu-home-greeting',
      instructions: homeInstructions(await this.context(userId, null, null)),
      prompt: 'Greet the person.',
    });
    const reply = text.trim() && !isAbusive(text) ? text.trim() : SAFE_REPLY;
    await this.memory.record(id, [{ role: 'assistant', content: reply }]);
    return { sessionId: id, reply };
  }

  private async context(
    userId: string,
    greeting: string | null,
    message: string | null,
  ) {
    const [firstName, { today }, recent, studied, memory, toldLiking] =
      await Promise.all([
        this.home.firstName(userId),
        this.progress.calendar(),
        this.home.recent(userId),
        this.progress.studied(userId),
        this.memory.read(userId),
        this.home.toldLiking(userId),
      ]);
    const recalled: Recalled[] = message
      ? await this.recall.recall(userId, message)
      : [];
    return {
      firstName,
      today,
      recent,
      studied,
      memory,
      recalled,
      toldLiking,
      opening: message === null,
      greeting,
    };
  }
}
