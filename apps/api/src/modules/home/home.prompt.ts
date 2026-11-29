import type { AranduMemory } from '@arandu/contracts';
import { VOICE, WHO } from '../arandu/arandu.voice.js';
import {
  curriculaText,
  grounding,
  memoryText,
  studiedText,
} from '../career-chat/career-chat.prompt.js';
import type { ProfessionFirstTerm } from '../careers/careers.repository.js';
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
  /** The career of the person's journey with its curricula, and the course they chose; null without one or curricula. */
  career: { profession: ProfessionFirstTerm; chosen: string | null } | null;
}

const FEEDBACK = `

The feedback fields, read only from what the person said in this conversation, null when they did not say it:
- difficulty: "facil", "justo" or "dificil", how hard the lessons feel to them.
- variety: "pouca" when they find the exercises repetitive, "boa" when they say they like the variety.
- liking: "gosta", "neutro" or "nao_gosta", how they feel about the career.
- quote: their own words that best say it, up to 300 characters.`;

/** Arandu on the home: it greets the person with what they lived lately and talks about how the career feels. */
export function homeInstructions(c: HomeContext): string {
  // Nothing ever finished: the first visit after the onboarding, not a return.
  const firstVisit = !c.studied.length && !c.recent.length;
  return `${WHO}

The person is on the app's home, between lessons. ${
    c.opening && firstVisit
      ? `They just finished the onboarding, where they already met you, and have not opened any chapter yet: this is
their first time here, not a return. Greet them${c.firstName ? ` by their first name, ${c.firstName},` : ''} without introducing yourself or saying your name, and without
"de volta", "de novo" or "da última vez". Invite them to open their first chapter, which waits on their path, without
naming or describing it, and end with one light question about starting, with no adjective about them ("Que tal
abrir agora?"). Do not ask how they feel about the career:
they have not lived it yet.`
      : c.opening && !c.recent.length
        ? `They studied before but did nothing since their last visit. Welcome them back${c.firstName ? ` by their first name, ${c.firstName},` : ''} and
ask one light question about picking up where they left off, naming only a subject they studied: you were not given
what its chapters say, so never describe a chapter, an idea or a theme of it.${
            c.toldLiking
              ? ' Do not ask how they feel about the career: they told you this week.'
              : ' The question may also be how they feel about the career.'
          }`
        : c.opening
          ? `They just came in and you open the conversation: greet them${c.firstName ? ` by their first name, ${c.firstName},` : ''} and bring
up one concrete thing from what they did lately, such as a chapter they finished or one idea they missed, never a list
and never a grade. Then ask one question about that thing, and vary it from day to day: what they made of an idea,
whether a part clicked or still feels loose, what they would like to see next.${
              c.toldLiking
                ? ' Do not ask how they feel about the career: they told you this week.'
                : ' This time the question may also be how they feel about the career.'
            }`
          : `${c.greeting ? `You opened this conversation with: "${c.greeting}". ` : ''}Now you talk with them about how the
career and the lessons feel: what they liked, what was hard, what they missed. Listen more than you explain, and when
they ask about their career, its subjects or the institutions that teach it, answer from what you know below. This
replaces the rules about length and about ending with exactly one question below: each reply is 1 or 2 short sentences,
never 3, and ends with a question only now and then, when it truly moves the talk forward; most replies just answer.
When they say goodbye or thank you, answer warmly and stop with no question, so the talk can end.`
  }

${VOICE}
- Never give or hint at answers to the exercises: they are for the person to discover. Point them back to the
  chapter in a statement, never in a question.
- One question mark per reply: no second question, not even an either/or follow-up ("foi isso, ou aquilo?").${
    c.opening
      ? ''
      : `${FEEDBACK}
- usedCurricula: true only when your reply names a subject, an institution, hours or a source from the curricula.

${careerText(c.career)}`
  }

Today is ${c.today}.${recentText(c.recent)}${studiedText(c.studied)}${memoryText(c.memory)}${recalledText(c.recalled)}`;
}

// The curricula are the only hard data: what is not in them, Arandu says it does not have, and offers what it has.
function careerText(career: HomeContext['career']): string {
  if (!career)
    return `What you know, and its limits:
- You have no curricula for this person's career yet. If they ask about subjects, institutions or other facts of a
  career, say plainly you do not have them yet and never invent them: no subjects, institutions, cut-off scores,
  salaries or rankings.`;
  return `${grounding(`"${career.profession.name}", the career they chose,`)}
- Campus life, admission, cut-off scores, prices and anything else that is not listed: say you do not have it, then
  offer what you do have, such as the subjects of the first semester.${
    career.chosen
      ? `
- The course they chose: ${career.chosen}.`
      : ''
  }

Curricula:
${curriculaText(career.profession)}`;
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
