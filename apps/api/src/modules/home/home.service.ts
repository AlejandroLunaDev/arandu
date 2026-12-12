import type {
  ChatMessage,
  HomeChatReply,
  HomeChatRequest,
  Source,
} from '@arandu/contracts';
import { AiService } from '@nestjs/ai';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  blocksMessage,
  isAbusive,
  SAFE_REPLY,
} from '../arandu/arandu.safety.js';
import {
  RECENT_MESSAGES,
  sourcesOf,
} from '../career-chat/career-chat.service.js';
import { CareersRepository } from '../careers/careers.repository.js';
import type { Recalled } from '../memory/memory.repository.js';
import { MemoryService } from '../memory/memory.service.js';
import { RecallService } from '../memory/recall.service.js';
import { ProgressRepository } from '../progress/progress.repository.js';
import { type HomeContext, homeInstructions } from './home.prompt.js';
import { HomeRepository } from './home.repository.js';

// The reply last, so the model reads what the person told about the experience before it writes.
const homeTurn = z.object({
  difficulty: z.enum(['facil', 'justo', 'dificil']).nullable(),
  variety: z.enum(['pouca', 'boa']).nullable(),
  liking: z.enum(['gosta', 'neutro', 'nao_gosta']).nullable(),
  quote: z.string().max(300).nullable(),
  usedCurricula: z.boolean(),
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
    private readonly careers: CareersRepository,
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
    if (blocksMessage(message))
      return { sessionId: id, reply: SAFE_REPLY, sources: [] };

    const said: ChatMessage = { role: 'user', content: message };
    const greeting =
      history[0]?.role === 'assistant' ? history[0].content : null;
    const messages = [...history, said];
    // The conversation starts on the person's turn: the greeting reaches the model through the instructions.
    while (messages[0]?.role === 'assistant') messages.shift();
    const { reply, sources, feedback } = await this.reply(
      await this.context(userId, greeting, message),
      messages,
    );
    if (feedback) await this.home.saveFeedback(id, userId, feedback);
    await this.memory.record(id, [said, { role: 'assistant', content: reply }]);
    return { sessionId: id, reply, sources };
  }

  /** Arandu's reply to the conversation in that context, writing nothing; the feedback is null for an abusive reply. */
  async reply(context: HomeContext, messages: ChatMessage[]) {
    const { object } = await this.ai.generateObject({
      label: 'arandu-home',
      schema: homeTurn,
      instructions: homeInstructions(context),
      messages,
      // Room for a short lesson when the person asks to learn a subject they tried.
      maxOutputTokens: 700,
    });
    const { reply, quote, usedCurricula, ...rest } = object;
    // A model can leak its own reasoning into the reply after a stray JSON brace: only what comes before it is said.
    const text = (reply.split(/[{}]/)[0] ?? '').trim();
    const safe = text !== '' && !isAbusive(text);
    // The model only says it used the curricula; the sources are the server's own.
    const sources: Source[] =
      safe && usedCurricula && context.career
        ? sourcesOf(context.career.profession)
        : [];
    return {
      reply: safe ? text : SAFE_REPLY,
      sources,
      feedback: safe ? { ...rest, quote: quote?.trim() || null } : null,
    };
  }

  /** Opens a new session with Arandu's greeting. */
  private async greet(userId: string): Promise<HomeChatReply> {
    const id = await this.memory.openSession(userId, 'home');
    const reply = await this.greeting(await this.context(userId, null, null));
    await this.memory.record(id, [{ role: 'assistant', content: reply }]);
    return { sessionId: id, reply, sources: [] };
  }

  /** Arandu's greeting in that context, writing nothing. */
  async greeting(context: HomeContext): Promise<string> {
    const { text } = await this.ai.generateText({
      label: 'arandu-home-greeting',
      instructions: homeInstructions(context),
      prompt: 'Greet the person.',
    });
    return text.trim() && !isAbusive(text) ? text.trim() : SAFE_REPLY;
  }

  private async context(
    userId: string,
    greeting: string | null,
    message: string | null,
  ): Promise<HomeContext> {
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
    // Only a talk needs the curricula: the greeting is about what they did.
    const journey = message ? await this.home.career(userId) : null;
    const profession = journey && (await this.careers.firstTerm(journey.slug));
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
      career:
        journey && profession?.courses.length
          ? { profession, chosen: journey.chosen }
          : null,
    };
  }
}
