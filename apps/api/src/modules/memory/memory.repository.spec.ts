import type { AranduProfile } from '@arandu/contracts';
import { UnauthorizedException } from '@nestjs/common';
import type { Sql } from '../../core/database/database.module.js';
import { MemoryRepository, PersonGoneError } from './memory.repository.js';

const pgError = (code: string, constraint_name: string) =>
  Object.assign(new Error('pg'), { code, constraint_name });

/** A sql tag whose every query (and transaction) rejects with `error`. */
const failingRepository = (error: unknown) => {
  const tag = Object.assign(() => Promise.reject(error), {
    json: (v: unknown) => v,
    begin: () => Promise.reject(error),
  });
  return new MemoryRepository(tag as unknown as Sql);
};

const writes: [string, (r: MemoryRepository) => Promise<unknown>][] = [
  ['createSession', (r) => r.createSession('u', 'onboarding')],
  ['saveProfile', (r) => r.saveProfile('u', {} as AranduProfile)],
  ['saveFacts', (r) => r.saveFacts('u', [], [], ['s1'], [1])],
];

describe('MemoryRepository writes for a deleted account', () => {
  it.each(writes)(
    '%s maps the user FK violation to PersonGoneError',
    async (_, write) => {
      for (const constraint of [
        'arandu_memories_user_id_fkey',
        'arandu_sessions_user_id_fkey',
        'arandu_facts_user_id_fkey',
      ]) {
        const rejected = write(failingRepository(pgError('23503', constraint)));
        await expect(rejected).rejects.toBeInstanceOf(PersonGoneError);
        await expect(rejected).rejects.toBeInstanceOf(UnauthorizedException);
        await expect(rejected).rejects.toThrow('This account no longer exists');
      }
    },
  );

  it.each(writes)(
    '%s rethrows a 23503 on another constraint as is',
    async (_, write) => {
      const error = pgError('23503', 'arandu_sessions_profession_slug_fkey');

      await expect(write(failingRepository(error))).rejects.toBe(error);
    },
  );

  it.each(writes)('%s rethrows a non-23503 error as is', async (_, write) => {
    const error = pgError('23505', 'arandu_memories_user_id_fkey');

    await expect(write(failingRepository(error))).rejects.toBe(error);
  });
});

/** A sql tag that answers each query with the next scripted rows. */
const scripted = (...answers: unknown[][]) => {
  const next = [...answers];
  return new MemoryRepository(
    vi.fn(() => Promise.resolve(next.shift() ?? [])) as unknown as Sql,
  );
};

const fact = {
  id: 3,
  text: 'Gosta de xadrez',
  source: 'onboarding',
  created_at: new Date('2026-11-01T00:00:00Z'),
};

describe('MemoryRepository facts', () => {
  it('facts maps the rows to the contract', async () => {
    const facts = await scripted([fact]).facts('u');

    expect(facts).toEqual([
      {
        id: 3,
        text: 'Gosta de xadrez',
        source: 'onboarding',
        createdAt: '2026-11-01T00:00:00.000Z',
      },
    ]);
  });

  it('read joins the facts into the summary and lists them', async () => {
    const memory = await scripted(
      [{ profile: null }],
      [fact, { ...fact, id: 4, text: 'Odeia prova' }],
      [],
    ).read('u');

    expect(memory.summary).toBe('Gosta de xadrez\nOdeia prova');
    expect(memory.facts.map((f) => f.id)).toEqual([3, 4]);
    expect(memory.profile).toBeNull();
  });

  it('read has an empty summary for a new person', async () => {
    const memory = await scripted([], [], []).read('u');

    expect(memory).toMatchObject({ summary: '', facts: [], sessions: [] });
  });

  it('deleteFact is true when a row of the person went away', async () => {
    await expect(
      scripted([{ '?column?': 1 }]).deleteFact('u', 3),
    ).resolves.toBe(true);
  });

  it('deleteFact is false when the fact is not theirs', async () => {
    await expect(scripted([]).deleteFact('u', 3)).resolves.toBe(false);
  });
});

describe('MemoryRepository unsummarized', () => {
  const question = { id: 9, topic_text: 'Limites', question: 'Por que 0/0?' };

  it('is empty when nothing is pending', async () => {
    await expect(scripted([], []).unsummarized('u')).resolves.toEqual({
      sessionIds: [],
      questionIds: [],
      transcript: '',
    });
  });

  it('returns chapter questions even with no session', async () => {
    const result = await scripted([], [question]).unsummarized('u');

    expect(result.sessionIds).toEqual([]);
    expect(result.questionIds).toEqual([9]);
    expect(result.transcript).toBe(
      'Questions on chapter cards (source chapter):\n- (Limites) Por que 0/0?',
    );
  });

  it('puts the sessions first and the questions after them', async () => {
    const result = await scripted(
      [{ id: 's1' }],
      [question],
      [
        {
          id: 's1',
          kind: 'onboarding',
          slug: null,
          role: 'user',
          content: 'Oi',
        },
      ],
    ).unsummarized('u');

    expect(result.sessionIds).toEqual(['s1']);
    expect(result.questionIds).toEqual([9]);
    expect(result.transcript).toBe(
      'Session (source onboarding):\nuser: Oi\n\nQuestions on chapter cards (source chapter):\n- (Limites) Por que 0/0?',
    );
  });
});

describe('MemoryRepository saveFacts', () => {
  type Row = { id: number; text: string };
  /** Runs saveFacts on a transaction that answers the locking selects and records the other statements. */
  const run = async ({
    now = [],
    readIds = now.map((f) => f.id),
    facts = [],
    sessionIds = [],
    questionIds = [],
    sessionsLeft = sessionIds.length,
    questionsLeft = questionIds.length,
  }: {
    now?: Row[];
    readIds?: number[];
    facts?: { text: string; source: 'chapter' }[];
    sessionIds?: string[];
    questionIds?: number[];
    sessionsLeft?: number;
    questionsLeft?: number;
  }) => {
    const statements: string[] = [];
    const helpers: unknown[] = [];
    const tx = (first: unknown) => {
      if (Array.isArray(first) && 'raw' in first) {
        const q = first.join('?').replace(/\s+/g, ' ').trim();
        statements.push(q);
        if (q.startsWith('select id::int')) return Promise.resolve(now);
        if (q.includes('from public.arandu_sessions'))
          return Promise.resolve(
            Array.from({ length: sessionsLeft }, () => ({})),
          );
        if (q.includes('from public.chapter_questions'))
          return Promise.resolve(
            Array.from({ length: questionsLeft }, () => ({})),
          );
        return Promise.resolve([]);
      }
      helpers.push(first);
      return first;
    };
    const sql = { begin: (fn: (t: unknown) => Promise<boolean>) => fn(tx) };
    const saved = await new MemoryRepository(sql as unknown as Sql).saveFacts(
      'u',
      readIds,
      facts,
      sessionIds,
      questionIds,
    );
    const writes = statements.filter((q) => !q.startsWith('select'));
    return { saved, statements, writes, helpers };
  };

  const old = [
    { id: 1, text: 'a' },
    { id: 2, text: 'b' },
  ];

  it('keeps the facts the list repeats, drops the others, inserts the new and marks the folded', async () => {
    const { saved, writes, helpers } = await run({
      now: old,
      facts: [
        { text: 'b', source: 'chapter' },
        { text: 'c', source: 'chapter' },
      ],
      sessionIds: ['s1'],
      questionIds: [4],
    });

    expect(saved).toBe(true);
    expect(writes).toEqual([
      'delete from public.arandu_facts where id in ?',
      'insert into public.arandu_facts ?',
      'update public.arandu_sessions set summarized_at = now() where id in ?',
      'update public.chapter_questions set summarized_at = now() where id in ?',
    ]);
    expect(helpers).toContainEqual([1]);
    expect(helpers).toContainEqual([
      { user_id: 'u', text: 'c', source: 'chapter' },
    ]);
  });

  it('writes nothing when the list only repeats what is there and there is nothing to mark', async () => {
    const { saved, writes } = await run({
      now: old,
      facts: [
        { text: 'a', source: 'chapter' },
        { text: 'b', source: 'chapter' },
      ],
    });

    expect(saved).toBe(true);
    expect(writes).toEqual([]);
  });

  it('cuts a new fact to 300 characters', async () => {
    const { helpers } = await run({
      facts: [{ text: 'x'.repeat(400), source: 'chapter' }],
    });

    const [rows] = helpers as [{ text: string }[]];
    expect(rows[0]!.text).toHaveLength(300);
  });

  it.each([
    ['a fact was deleted meanwhile', { readIds: [1, 2, 3] }],
    ['a fact appeared meanwhile', { readIds: [1] }],
    [
      'a session was forgotten meanwhile',
      { sessionIds: ['s1', 's2'], sessionsLeft: 1 },
    ],
    ['a question was folded meanwhile', { questionIds: [4], questionsLeft: 0 }],
  ])('saves nothing and returns false when %s', async (_, over) => {
    const { saved, writes } = await run({
      now: old,
      facts: [{ text: 'z', source: 'chapter' }],
      ...over,
    });

    expect(saved).toBe(false);
    expect(writes).toEqual([]);
  });
});

describe('MemoryRepository conversations', () => {
  const session = (startedAt: string, kind = 'career') => ({
    id: 's1',
    kind,
    professionSlug: 'direito',
    startedAt: new Date(startedAt),
    messages: [{ role: 'user', text: 'Oi' }],
  });
  const card = (createdAt: string) => ({
    disciplineId: 7,
    topic: 2,
    question: 'Por que 0/0?',
    answer: 'Porque sim.',
    createdAt: new Date(createdAt),
  });

  it('merges sessions and cards, newest first', async () => {
    const { conversations } = await scripted(
      [session('2026-11-03T00:00:00Z'), session('2026-11-01T00:00:00Z')],
      [card('2026-11-02T00:00:00Z')],
    ).conversations('u');

    expect(conversations.map((c) => [c.kind, c.startedAt])).toEqual([
      ['career', '2026-11-03T00:00:00.000Z'],
      ['card', '2026-11-02T00:00:00.000Z'],
      ['career', '2026-11-01T00:00:00.000Z'],
    ]);
  });

  it('maps a chapter question to a card with its question and answer', async () => {
    const { conversations } = await scripted(
      [],
      [card('2026-11-02T00:00:00Z')],
    ).conversations('u');

    expect(conversations).toEqual([
      {
        sessionId: null,
        kind: 'card',
        startedAt: '2026-11-02T00:00:00.000Z',
        professionSlug: null,
        chapter: { disciplineId: 7, topic: 2 },
        messages: [
          { role: 'user', text: 'Por que 0/0?' },
          { role: 'assistant', text: 'Porque sim.' },
        ],
      },
    ]);
  });

  it('keeps a session as it is, with no chapter', async () => {
    const { conversations } = await scripted(
      [session('2026-11-01T00:00:00Z')],
      [],
    ).conversations('u');

    expect(conversations[0]).toMatchObject({
      sessionId: 's1',
      kind: 'career',
      professionSlug: 'direito',
      chapter: null,
      messages: [{ role: 'user', text: 'Oi' }],
    });
  });

  it('is empty for a person with no conversations', async () => {
    await expect(scripted([], []).conversations('u')).resolves.toEqual({
      conversations: [],
    });
  });

  it('caps the merged list at 50, dropping the oldest', async () => {
    const day = (n: number) => new Date(Date.UTC(2026, 0, n)).toISOString();
    const sessions = Array.from({ length: 40 }, (_, i) => session(day(i + 1)));
    const cards = Array.from({ length: 40 }, (_, i) => card(day(i + 41)));

    const { conversations } = await scripted(sessions, cards).conversations(
      'u',
    );

    expect(conversations).toHaveLength(50);
    expect(conversations[0]!.startedAt).toBe(day(80));
    expect(conversations[49]!.startedAt).toBe(day(31));
  });

  it('asks both reads for the person', async () => {
    const sql = vi.fn(() => Promise.resolve([]));
    await new MemoryRepository(sql as unknown as Sql).conversations('u1');

    expect(sql).toHaveBeenCalledTimes(2);
    for (const call of sql.mock.calls as unknown[][])
      expect(call).toContain('u1');
  });
});

describe('MemoryRepository saveCovered', () => {
  it('passes the plain array, never sql.array', async () => {
    const array = vi.fn();
    const tag = Object.assign(vi.fn().mockResolvedValue([]), { array });
    const covered = ['situation', 'interests'] as AranduProfile['covered'];

    await new MemoryRepository(tag as unknown as Sql).saveCovered(
      's1',
      covered,
    );

    expect(tag.mock.calls[0]?.slice(1)).toEqual([covered, 's1']);
    expect(array).not.toHaveBeenCalled();
  });
});

describe('MemoryRepository home talks (#199)', () => {
  /** A sql tag that records every query's text and values. */
  const recording = () => {
    const queries: { text: string; values: unknown[] }[] = [];
    const tag = vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
      queries.push({ text: strings.join('?'), values });
      return Promise.resolve([]);
    });
    return { repo: new MemoryRepository(tag as unknown as Sql), queries };
  };

  it('deletes only the home talks of the person, and with memory on only the folded ones', async () => {
    const { repo, queries } = recording();

    await repo.deleteHomeSessions('u', false);

    const [query] = queries;
    expect(query?.text).toContain('delete from public.arandu_sessions');
    expect(query?.text).toContain('user_id = ?');
    expect(query?.text).toContain("kind = 'home'");
    expect(query?.text).toContain('summarized_at is not null');
    expect(query?.values).toEqual(['u', false]);
  });

  it('a new message unfolds its session, so a talk picked up after its fold is learned', async () => {
    const { repo, queries } = recording();

    await repo.addMessages('s1', [{ role: 'user', content: 'Oi' }]);

    const insert = queries.find((q) =>
      q.text.includes('insert into public.arandu_messages'),
    );
    expect(insert?.text).toContain(
      'update public.arandu_sessions set summarized_at = null where id = ?',
    );
    expect(insert?.values[0]).toBe('s1');
  });
});

describe('MemoryRepository setEnabled', () => {
  /** A transaction whose queries answer `off` to the switch read, and that records every query. */
  const recording = (off: boolean) => {
    const queries: string[] = [];
    const tx = vi.fn((strings: TemplateStringsArray) => {
      const text = strings.join('?');
      queries.push(text);
      return Promise.resolve(text.includes('not enabled') && off ? [{}] : []);
    });
    const sql = { begin: (fn: (t: typeof tx) => unknown) => fn(tx) };
    return { repo: new MemoryRepository(sql as unknown as Sql), queries };
  };

  it('turning memory back on marks what was said while off as folded, so Arandu never learns it', async () => {
    const { repo, queries } = recording(true);

    await repo.setEnabled('u', true);

    expect(
      queries.some((q) =>
        q.includes('update public.arandu_sessions set summarized_at'),
      ),
    ).toBe(true);
    expect(
      queries.some((q) =>
        q.includes('update public.chapter_questions set summarized_at'),
      ),
    ).toBe(true);
  });

  it('turning it on while it was already on, or off, folds nothing away', async () => {
    for (const [off, enabled] of [
      [false, true],
      [true, false],
    ] as const) {
      const { repo, queries } = recording(off);

      await repo.setEnabled('u', enabled);

      expect(queries.some((q) => q.includes('summarized_at = now()'))).toBe(
        false,
      );
    }
  });
});
