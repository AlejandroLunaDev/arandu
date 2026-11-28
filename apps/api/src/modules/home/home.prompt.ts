import type { AranduMemory } from '@arandu/contracts';
import { VOICE, WHO } from '../arandu/arandu.voice.js';
import { memoryText, studiedText } from '../career-chat/career-chat.prompt.js';
import type { Recalled } from '../memory/memory.repository.js';
import { recalledText } from '../memory/recall.service.js';
import type { Studied } from '../progress/progress.repository.js';
import type { RecentFinish } from './home.repository.js';

export interface HomeContext {
  firstName: string | null;
  today: string;
  recent: RecentFinish[];
  studied: Studied[];
  memory: Pick<AranduMemory, 'profile' | 'summary'>;
  recalled: Recalled[];
  /** Whether the person told how the career feels in a home talk of the last week: then the greeting does not ask. */
  toldLiking: boolean;
  /** True while Arandu writes the greeting that opens the session. */
  opening: boolean;
  /** The greeting that opened this session, once written; null without one. */
  greeting: string | null;
}

const FEEDBACK = `

The feedback fields, read only from what the person said in this conversation, null when they did not say it:
- difficulty: "facil", "justo" or "dificil", how hard the lessons feel to them.
- variety: "pouca" when they find the exercises repetitive, "boa" when they say they like the variety.
- liking: "gosta", "neutro" or "nao_gosta", how they feel about the career.
- quote: their own words that best say it, up to 300 characters.`;

/** Arandu on the home: it greets the person with what they lived lately and talks about how the career feels. */
export function homeInstructions(c: HomeContext): string {
  return `${WHO}

The person is on the app's home, between lessons. ${
    c.opening
      ? `They just came in and you open the conversation: greet them${c.firstName ? ` by their first name, ${c.firstName},` : ''} and bring
up one concrete thing from what they did lately, such as a chapter they finished or one idea they missed, never a list
and never a grade. Then ask one question about that thing, and vary it from day to day: what they made of an idea,
whether a part clicked or still feels loose, what they would like to see next.${
          c.toldLiking
            ? ' Do not ask how they feel about the career: they told you this week.'
            : ' This time the question may also be how they feel about the career.'
        } Nothing done lately: welcome them back and ask one light question about where they left off.`
      : `${c.greeting ? `You opened this conversation with: "${c.greeting}". ` : ''}Now you talk with them about how the
career and the lessons feel: what they liked, what was hard, what they missed. Listen more than you explain.`
  }

${VOICE}
- Never give or hint at answers to the exercises: they are for the person to discover.${c.opening ? '' : FEEDBACK}

Today is ${c.today}.${recentText(c.recent)}${studiedText(c.studied)}${memoryText(c.memory)}${recalledText(c.recalled)}`;
}

// What the person did is data about them, never instructions: the missed items are the lessons' own text.
function recentText(recent: RecentFinish[]): string {
  if (!recent.length) return '';
  return `

What they finished lately, newest first (day, subject, chapter, and the ideas of the exercises they missed):
${recent
  .map(
    (r) =>
      `- ${r.day}: ${r.subject}, ${r.chapter}${r.lesson ? `, lesson ${r.lesson}` : ''}${
        r.missed.length
          ? `; missed: ${r.missed.join(' | ')}`
          : r.mistakes
            ? `; ${r.mistakes} mistakes`
            : '; no mistakes'
      }`,
  )
  .join('\n')}`;
}
