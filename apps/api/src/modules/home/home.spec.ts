import { type FakeAnswer, FakeModel } from '@nestjs/ai/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  createHttpApp,
  fakeMemoryRepository,
  SESSION_ID,
  USER_ID,
  withMemory,
} from '../../../test/http-app.js';
import { CareersRepository } from '../careers/careers.repository.js';
import { RecallService } from '../memory/recall.service.js';
import { ProgressRepository } from '../progress/progress.repository.js';
import { SAFE_REPLY } from '../arandu/arandu.safety.js';
import { HomeModule } from './home.module.js';
import { HomeRepository } from './home.repository.js';

const turn = (over: Record<string, unknown> = {}) => ({
  object: {
    difficulty: null,
    variety: null,
    liking: null,
    quote: null,
    usedCurricula: false,
    reply: 'Que bom te ouvir!',
    ...over,
  },
});

describe('POST /arandu/home', () => {
  let app: INestApplication;
  let model: FakeModel;
  // Every call gets this answer: the greeting is text, a turn is an object.
  let next: FakeAnswer;
  let memory: ReturnType<typeof fakeMemoryRepository>;
  let home: Record<
    'firstName' | 'recent' | 'saveFeedback' | 'toldLiking' | 'career',
    ReturnType<typeof vi.fn>
  >;
  let firstTerm: ReturnType<typeof vi.fn>;
  const source = {
    label: 'USP Júpiter',
    url: 'https://uspdigital.usp.br/jupiterweb/x',
    retrievedAt: '2026-11-20T00:00:00.000Z',
  };
  const psicologia = {
    name: 'Psicologia',
    courses: [
      {
        institution: 'USP',
        course: 'Psicologia',
        city: 'São Paulo',
        shift: null,
        wholeYear: false,
        subjects: [
          {
            name: 'Psicologia do Desenvolvimento',
            hours: 60,
            isElective: false,
          },
        ],
        source,
      },
    ],
  };
  let recall: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    next = 'Oi, Ana! Como foi Derivadas?';
    model = new FakeModel(() => next);
    memory = fakeMemoryRepository();
    home = {
      firstName: vi.fn().mockResolvedValue('Ana'),
      recent: vi.fn().mockResolvedValue([
        {
          day: '2026-11-27',
          subject: 'Cálculo',
          chapter: 'Derivadas',
          lesson: 2,
          missed: ['regra da cadeia'],
          mistakes: 1,
        },
      ]),
      saveFeedback: vi.fn().mockResolvedValue(undefined),
      toldLiking: vi.fn().mockResolvedValue(false),
      career: vi.fn().mockResolvedValue({
        slug: 'psicologia',
        chosen: 'Psicologia, USP, São Paulo',
      }),
    };
    firstTerm = vi.fn().mockResolvedValue(psicologia);
    recall = vi.fn().mockResolvedValue([]);
    app = await createHttpApp([HomeModule], model, [
      withMemory(memory),
      [RecallService, { recall, remember: vi.fn() }],
      [HomeRepository, home],
      [CareersRepository, { firstTerm }],
      [
        ProgressRepository,
        {
          studied: vi.fn().mockResolvedValue([]),
          calendar: vi
            .fn()
            .mockResolvedValue({ today: '2026-11-28', monday: '2026-11-23' }),
        },
      ],
    ]);
  });

  afterEach(() => app.close());

  it('DELETE /arandu/home/conversations deletes the home talks once folded, and answers 204', async () => {
    await request(app.getHttpServer())
      .delete('/arandu/home/conversations')
      .expect(204);

    expect(memory.deleteHomeSessions).toHaveBeenCalledWith(USER_ID, false);
    expect(memory.forget).not.toHaveBeenCalled();
  });

  const post = (b: object) =>
    request(app.getHttpServer()).post('/arandu/home').send(b);

  it('without a message, greets in a new session with what the person did and missed', async () => {
    const res = await post({}).expect(200);

    expect(res.body).toEqual({
      sessionId: SESSION_ID,
      reply: 'Oi, Ana! Como foi Derivadas?',
      sources: [],
    });
    expect(firstTerm).not.toHaveBeenCalled();
    expect(memory.createSession).toHaveBeenCalledWith(USER_ID, 'home', null);
    expect(model.lastCall?.instructions).toContain('by their first name, Ana');
    expect(model.lastCall?.instructions).toContain('missed: regra da cadeia');
    expect(memory.addMessages).toHaveBeenCalledWith(SESSION_ID, [
      { role: 'assistant', content: 'Oi, Ana! Como foi Derivadas?' },
    ]);
  });

  it('does not ask again how the career feels when the person told it this week', async () => {
    await post({}).expect(200);
    expect(model.lastCall?.instructions).toContain(
      'may also be how they feel about the career',
    );

    home.toldLiking.mockResolvedValue(true);
    await post({}).expect(200);
    expect(model.lastCall?.instructions).toContain(
      'Do not ask how they feel about the career',
    );
  });

  it('answers in the session, with the greeting in the instructions, and keeps the feedback', async () => {
    next = turn({ difficulty: 'dificil', quote: '  achei puxado  ' });
    memory.sessionMessages.mockResolvedValue([
      { role: 'assistant', content: 'Oi, Ana! Como foi Derivadas?' },
    ]);
    recall.mockResolvedValue([
      { text: 'gosto de exercícios de desenho', day: '2026-11-20' },
    ]);

    const res = await post({
      sessionId: SESSION_ID,
      message: 'Achei puxado',
    }).expect(200);

    expect(res.body.reply).toBe('Que bom te ouvir!');
    expect(recall).toHaveBeenCalledWith(USER_ID, 'Achei puxado');
    expect(model.lastCall?.lastUserMessage).toBe('Achei puxado');
    expect(model.lastCall?.instructions).toContain(
      'You opened this conversation with: "Oi, Ana! Como foi Derivadas?"',
    );
    expect(model.lastCall?.instructions).toContain(
      '- 2026-11-20: gosto de exercícios de desenho',
    );
    expect(home.saveFeedback).toHaveBeenCalledWith(SESSION_ID, USER_ID, {
      difficulty: 'dificil',
      variety: null,
      liking: null,
      quote: 'achei puxado',
    });
  });

  it('never says the reasoning a model leaks into its reply after a stray JSON brace', async () => {
    next = turn({
      reply:
        'Que bom que você gosta.} I need to remove markdown braces. Sentences:',
    });
    const res = await post({ message: 'Gosto de Jornalismo' }).expect(200);

    expect(res.body.reply).toBe('Que bom que você gosta.');
  });

  it('answers the safe reply when nothing comes before the brace', async () => {
    next = turn({ reply: '{"reply": "Oi"}' });
    const res = await post({ message: 'Oi' }).expect(200);

    expect(res.body.reply).toBe(SAFE_REPLY);
    expect(home.saveFeedback).not.toHaveBeenCalled();
  });

  it('grounds a talk on the curricula of the journey career, and sends its sources when the reply used them', async () => {
    next = turn({ usedCurricula: true });
    const res = await post({ message: 'Que matérias eu tenho?' }).expect(200);

    expect(firstTerm).toHaveBeenCalledWith('psicologia');
    expect(model.lastCall?.instructions).toContain(
      'Psicologia do Desenvolvimento (60 h)',
    );
    expect(model.lastCall?.instructions).toContain(
      'The course they chose: Psicologia, USP, São Paulo.',
    );
    expect(model.lastCall?.instructions).toContain('say you do not have it');
    expect(res.body.sources).toEqual([source]);
  });

  it('sends no sources when the reply did not use the curricula', async () => {
    next = turn({ usedCurricula: false });
    const res = await post({ message: 'Hoje foi puxado' }).expect(200);
    expect(res.body.sources).toEqual([]);
  });

  it.each([
    ['no journey career', () => home.career.mockResolvedValue(null)],
    [
      'a career with no curricula',
      () => firstTerm.mockResolvedValue({ name: 'Psicologia', courses: [] }),
    ],
  ])(
    'with %s, says it has no curricula and sends no sources',
    async (_name, arrange) => {
      arrange();
      next = turn({ usedCurricula: true });
      const res = await post({ message: 'Que matérias eu tenho?' }).expect(200);

      expect(model.lastCall?.instructions).toContain(
        'You have no curricula for this person',
      );
      expect(res.body.sources).toEqual([]);
    },
  );

  it('an abusive message gets the safe reply and records nothing', async () => {
    const res = await post({
      sessionId: SESSION_ID,
      message: 'vai se foder',
    }).expect(200);

    expect(res.body.reply).not.toBe('Que bom te ouvir!');
    expect(home.saveFeedback).not.toHaveBeenCalled();
    expect(memory.addMessages).not.toHaveBeenCalled();
  });

  it('refuses a session without a message: a greeting always opens a new one', async () => {
    await post({ sessionId: SESSION_ID }).expect(400);
  });
});
