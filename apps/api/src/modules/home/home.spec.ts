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
import { RecallService } from '../memory/recall.service.js';
import { ProgressRepository } from '../progress/progress.repository.js';
import { HomeModule } from './home.module.js';
import { HomeRepository } from './home.repository.js';

const turn = (over: Record<string, unknown> = {}) => ({
  object: {
    difficulty: null,
    variety: null,
    liking: null,
    quote: null,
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
    'firstName' | 'recent' | 'saveFeedback' | 'toldLiking',
    ReturnType<typeof vi.fn>
  >;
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
    };
    recall = vi.fn().mockResolvedValue([]);
    app = await createHttpApp([HomeModule], model, [
      withMemory(memory),
      [RecallService, { recall, remember: vi.fn() }],
      [HomeRepository, home],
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

  const post = (b: object) =>
    request(app.getHttpServer()).post('/arandu/home').send(b);

  it('without a message, greets in a new session with what the person did and missed', async () => {
    const res = await post({}).expect(200);

    expect(res.body).toEqual({
      sessionId: SESSION_ID,
      reply: 'Oi, Ana! Como foi Derivadas?',
    });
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
