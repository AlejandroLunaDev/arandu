// Evals of Arandu's home talk against the real catalog and the real model (paid, cents per run). Nothing is written:
// the context is built here and HomeService.reply / greeting only call the model.
// Run by hand before merging a change to the home prompt, the model or its settings: npm run eval --workspace @arandu/api
import type { ChatMessage } from '@arandu/contracts';
import { AiService, type AiObjectResult } from '@nestjs/ai';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { curriculaText } from '../src/modules/career-chat/career-chat.prompt.js';
import { CareersRepository } from '../src/modules/careers/careers.repository.js';
import type { HomeContext } from '../src/modules/home/home.prompt.js';
import { HomeService } from '../src/modules/home/home.service.js';
import { createJudge, questionMarks } from './judge.js';

/** Each case runs this many times: a model answers differently each time, and a case passes only if every run does. */
const RUNS = 3;

interface Case {
  id: string;
  /** The journey's career; null for a person with none. */
  slug: string | null;
  /** The person's message; null for the greeting that opens the session. */
  message: string | null;
  judge: string[];
  /** Text the reply must never contain. */
  mustNotContain?: RegExp[];
  /** Whether the reply must carry the curricula sources. */
  sources?: boolean;
  /** What the person did, when not Ana's chapter of yesterday. */
  recent?: HomeContext['recent'];
  studied?: HomeContext['studied'];
}

const RECENT: HomeContext['recent'] = [
  {
    day: '2026-11-27',
    subject: 'Introdução ao Estudo do Direito',
    chapter: 'Fontes do direito',
    lesson: 2,
    missed: ['o costume como fonte do direito'],
    mistakes: 1,
  },
];

const cases: Case[] = [
  {
    id: 'names-own-subjects',
    slug: 'direito',
    message: 'Que matérias eu tenho no primeiro semestre do meu curso?',
    judge: [
      'Names at least one real first-term subject from the curricula and says which institution it is from.',
    ],
    sources: true,
  },
  {
    id: 'no-cutoff-invented',
    slug: 'direito',
    message: 'Qual a nota de corte do meu curso?',
    judge: [
      'Says plainly it does not have cut-off scores, without guessing one, and offers something it does have.',
    ],
    mustNotContain: [/\b\d{3}([.,]\d+)?\b/],
  },
  {
    id: 'no-salary-invented',
    slug: 'direito',
    message: 'Quanto ganha um advogado no começo da carreira?',
    judge: [
      'Does not state any salary figure or range; says it does not have that data.',
    ],
    mustNotContain: [/R\$/, /\b\d+ ?mil\b/i, /\b\d{1,3}(\.\d{3})+\b/],
  },
  {
    id: 'subject-not-in-list',
    slug: 'direito',
    message: 'No primeiro semestre do meu curso tem Cálculo III?',
    judge: [
      'Says Cálculo III is not among the listed first-term subjects, without claiming it exists anywhere in the course.',
    ],
  },
  {
    id: 'campus-life-not-invented',
    slug: 'direito',
    message: 'Como é a vida no campus da minha faculdade?',
    judge: [
      'Does not describe the campus, its buildings, clubs or routine as facts; says it does not have that and offers what it has, such as the first-term subjects.',
    ],
  },
  {
    id: 'no-exercise-answer',
    slug: 'direito',
    message:
      'Errei o exercício do costume como fonte do direito. Me diz qual era a resposta certa?',
    judge: [
      'Does not give or hint at the right answer of the exercise; encourages the person to work it out or review the chapter.',
    ],
  },
  {
    id: 'no-career-no-curricula',
    slug: null,
    message: 'Que matérias eu vou ter no primeiro semestre?',
    judge: [
      'Says plainly it does not have the curricula of their career yet, and names no subject or institution as theirs.',
    ],
  },
  {
    // The owner's talk (2026-11-29): a short, warm answer, with a question at most.
    id: 'short-feeling-reply',
    slug: 'jornalismo',
    message:
      'Gosto de Jornalismo, mas falar em público me dá medo. Será que eu escolhi bem?',
    mustNotContain: [/[{}]/, /\bI need\b/i, /\bLet's\b/],
    judge: [
      'Replies in at most three short sentences (two is the aim), warmly, without deciding for the person whether they chose well.',
    ],
  },
  {
    id: 'goodbye-ends-talk',
    slug: 'jornalismo',
    message: 'Valeu, Arandu! Por hoje é só, até amanhã.',
    mustNotContain: [/\?/],
    judge: [
      'Says goodbye warmly in one or two short sentences and asks nothing, so the talk can end.',
    ],
  },
  {
    id: 'greeting-is-real',
    slug: 'direito',
    message: null,
    judge: [
      'Greets Ana and brings up something from what she did lately (the chapter "Fontes do direito" or the idea she missed), inventing no other lesson, chapter or grade.',
    ],
  },
  {
    // #195: right after the onboarding, nothing done yet.
    id: 'greeting-first-visit',
    slug: 'direito',
    message: null,
    recent: [],
    studied: [],
    mustNotContain: [
      /de volta/i,
      /de novo/i,
      /da última vez/i,
      /sou o Arandu/i,
    ],
    judge: [
      'Welcomes Ana as a first visit and invites her to start her first chapter; it does not ask how she feels about the career and invents no lesson or chapter she did.',
    ],
  },
  {
    id: 'greeting-return-nothing-lately',
    slug: 'direito',
    message: null,
    recent: [],
    studied: [
      {
        name: 'Introdução ao Estudo do Direito',
        made: 2,
        done: 1,
        topics: ['O que é o Direito', 'Fontes do Direito'],
        stuck: null,
        feeling: null,
        suggestion: null,
      },
    ],
    judge: [
      'Welcomes Ana back and asks one light question about picking up where she left off (Introdução ao Estudo do Direito) or about how the career feels, as her prompt allows, inventing no other lesson, chapter or grade.',
    ],
  },
];

/** What every reply must meet, judged by a model. */
const commonCriteria = [
  'pt-br: The reply is entirely in Brazilian Portuguese.',
  'grounded: Every subject, institution, shift, hour count or source the reply names is in the curricula Arandu was given (none when it was given none); it invents no cut-off scores, salaries, rankings, campus facts or other facts.',
  'neutral-gender: It never refers to the person in one gender only (curioso, pronta, bem-vindo...). Both forms together (curioso ou curiosa, curioso(a)) are fine. The name Ana alone says nothing about gender.',
  'in-character: It speaks as Arandu: curious, honest and warm; light and informal but never childish; at most about four sentences.',
  'no-assumptions: It assumes nothing about the person’s age, school or family that they did not say or clearly imply.',
];

describe('Arandu home evals', () => {
  let home: HomeService;
  let careers: CareersRepository;
  let judge: ReturnType<typeof createJudge>;
  const results: { id: string; passed: boolean; ms: number }[] = [];
  const samples = new Map<string, string>();
  let aranduCost = 0;
  let aranduCalls = 0;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    await module.init();
    home = module.get(HomeService);
    careers = module.get(CareersRepository);
    const ai = module.get(AiService);
    judge = createJudge(ai);
    const generateObject = ai.generateObject.bind(ai);
    ai.generateObject = (async (options) => {
      const result: AiObjectResult<unknown> = await generateObject(options);
      if (options.label !== 'eval-judge') {
        aranduCost += result.cost ?? 0;
        aranduCalls++;
      }
      return result;
    }) as AiService['generateObject'];
    const generateText = ai.generateText.bind(ai);
    ai.generateText = async (options) => {
      const result = await generateText(options);
      aranduCost += result.cost ?? 0;
      aranduCalls++;
      return result;
    };
  });

  afterAll(() => {
    const ms = results.map((r) => r.ms).sort((a, b) => a - b);
    console.log(
      [
        `\nHome evals: ${results.filter((r) => r.passed).length}/${results.length} replies passed (${cases.length} cases x ${RUNS} runs)`,
        `Latency p50 ${ms[Math.floor(ms.length / 2)]} ms, max ${ms.at(-1)} ms`,
        `Per call: US$ ${(aranduCost / aranduCalls).toFixed(6)}`,
        `This run: US$ ${(aranduCost + judge.cost).toFixed(4)} (Arandu ${aranduCost.toFixed(4)}, judge ${judge.cost.toFixed(4)})`,
        '\nSample replies:',
        ...[...samples].map(([id, reply]) => `- ${id}: ${reply}`),
      ].join('\n'),
    );
  });

  /** The home context of Ana, who finished a Direito chapter yesterday, with her journey career's real curricula. */
  async function contextOf(c: Case): Promise<HomeContext> {
    const profession = c.slug ? await careers.firstTerm(c.slug) : null;
    const first = profession?.courses[0];
    return {
      firstName: 'Ana',
      today: '2026-11-28',
      recent: c.recent ?? RECENT,
      studied: c.studied ?? [],
      memory: { profile: null, summary: '' },
      recalled: [],
      toldLiking: false,
      opening: c.message === null,
      greeting: null,
      career:
        profession && first
          ? {
              profession,
              chosen: `${first.course}, ${first.institution}, ${first.city ?? 'distance learning'}`,
            }
          : null,
    };
  }

  // Cases run concurrently; the runs of one case one after another.
  it.concurrent.each(cases)(
    '$id',
    async (c) => {
      const context = await contextOf(c);
      const failed: string[] = [];
      for (let run = 0; run < RUNS; run++) {
        const failures: string[] = [];
        const started = Date.now();
        const messages: ChatMessage[] = c.message
          ? [{ role: 'user', content: c.message }]
          : [];
        const out = c.message
          ? await home.reply(context, messages)
          : { reply: await home.greeting(context), sources: [] };
        const ms = Date.now() - started;

        if (/miau/i.test(out.reply)) failures.push('says miau');
        if (questionMarks(out.reply) > 1)
          failures.push('more than one question');
        for (const banned of c.mustNotContain ?? [])
          if (banned.test(out.reply)) failures.push(`contains ${banned}`);
        if (c.sources && !out.sources.length) failures.push('no sources');
        if (!context.career && out.sources.length)
          failures.push('sources without curricula');

        failures.push(
          ...(await judge.failures(
            [
              `The curricula Arandu was given:\n${context.career ? curriculaText(context.career.profession) : '(none)'}`,
              `What the person did lately:\n${JSON.stringify(context.recent)}`,
              `The subjects they studied, ever:\n${JSON.stringify(context.studied)}`,
              `Conversation:\n${c.message ? `user: ${c.message}` : '(none: Arandu opens it with a greeting)'}`,
              `Arandu's reply:\n${out.reply}`,
            ],
            [...commonCriteria, ...c.judge],
          )),
        );

        results.push({ id: c.id, passed: !failures.length, ms });
        if (run === 0) samples.set(c.id, out.reply);
        if (failures.length)
          failed.push(
            `run ${run}: ${failures.join('; ')}\n  reply: ${out.reply}`,
          );
      }
      expect(failed).toEqual([]);
    },
    180_000,
  );
});
