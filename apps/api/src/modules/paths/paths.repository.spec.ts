import type { Sql } from '../../core/database/database.module.js';
import { PathsRepository } from './paths.repository.js';

// Unit: `sql` is a mock (tagged template, also callable as the list helper), so nothing touches a database.
const row = (course: number, discipline: number, topics: string[]) => ({
  course_id: course,
  institution: 'Uni',
  course: 'Course',
  city: 'SP',
  discipline_id: discipline,
  code: null,
  subject: `Subject ${discipline}`,
  topics,
  source_label: 'src',
  source_url: 'https://example.test',
  retrieved_at: new Date('2026-01-02T03:04:05Z'),
});
const chapter = (d: number, t: number, text: string) => ({ d, t, text });

function repo(
  rows: ReturnType<typeof row>[],
  chapters: ReturnType<typeof chapter>[],
) {
  const results = [[{ name: 'Prof' }], rows, chapters];
  const sql = vi.fn((first: unknown) =>
    Array.isArray(first) && 'raw' in first
      ? Promise.resolve(results.shift())
      : first,
  );
  return new PathsRepository(sql as unknown as Sql);
}

const subjects = async (r: PathsRepository) =>
  (await r.careerPaths('prof'))?.paths.map((p) =>
    p.subjects.map((s) => s.topics),
  );

describe('PathsRepository.careerPaths (ready chapters only)', () => {
  const topics = ['t0', 't1', 't2', 't3'];

  it('keeps only the leading run of stored chapters', async () => {
    const r = repo(
      [row(1, 10, topics)],
      [chapter(10, 0, 't0'), chapter(10, 1, 't1'), chapter(10, 3, 't3')],
    );
    expect(await subjects(r)).toEqual([[['t0', 't1']]]);
  });

  it('omits a subject whose first chapter is missing', async () => {
    const r = repo(
      [row(1, 10, topics), row(1, 11, ['a'])],
      [chapter(10, 1, 't1'), chapter(11, 0, 'a')],
    );
    expect(await subjects(r)).toEqual([[['a']]]);
  });

  it('drops a path whose subjects are all omitted', async () => {
    const r = repo(
      [row(1, 10, topics), row(2, 11, ['a'])],
      [chapter(11, 0, 'a')],
    );
    const result = await r.careerPaths('prof');
    expect(result?.paths.map((p) => p.courseId)).toEqual([2]);
  });

  it('does not count a stored chapter whose text differs', async () => {
    const r = repo([row(1, 10, ['new text'])], [chapter(10, 0, 'old text')]);
    expect(await subjects(r)).toEqual([]);
  });

  it('keeps every topic when all are stored, up to DEMO_CHAPTERS', async () => {
    const r = repo(
      [row(1, 10, topics), row(1, 11, ['a'])],
      [...topics.map((text, t) => chapter(10, t, text)), chapter(11, 0, 'a')],
    );
    expect(await subjects(r)).toEqual([[['t0', 't1'], ['a']]]);
  });
});

// A mock `tx` that answers each query by a fragment of its SQL and records every query with its values.
type Answers = Partial<Record<string, unknown[]>>;
function txRepo(answers: Answers) {
  const calls: { sql: string; values: unknown[] }[] = [];
  const replies: [string, unknown[]][] = [
    ['union all', []],
    ['pg_advisory', []],
    ['as studied', [{ done: [], finished: false, studied: true }]],
    ['into public.lesson_results', [{}]],
    ['into public.caixas', [{ id: 9 }]],
    ['count(distinct', [{ mistakes: 0 }]],
    ['into public.chapter_results', [{}]],
    ['into public.experiences', []],
    ['sum(sabedoria)', [{ earned: 0 }]],
    ['as today', [{ today: 1 }]],
    [
      'wallets',
      [{ peixinhos: 0, currency: 0, marcadores: 0, vidas: 0, giftDue: false }],
    ],
  ];
  const tx = Object.assign(
    (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join('?');
      calls.push({ sql, values });
      const key = replies.find(([k]) => sql.includes(k))?.[0] ?? '';
      return Promise.resolve(
        answers[key] ?? replies.find(([k]) => k === key)?.[1],
      );
    },
    { json: (value: unknown) => ({ json: value }) },
  );
  const sql = {
    begin: (fn: (t: unknown) => unknown) => fn(tx),
  } as unknown as Sql;
  const into = (table: string) =>
    calls.find((c) => c.sql.includes(`into public.${table}`));
  return { repo: new PathsRepository(sql), calls, into };
}

const state = (done: number[], finished: boolean, studied = true) => ({
  'as studied': [{ done, finished, studied }],
});
const miss = (index: number) => ({ topic: 0, index });

describe('PathsRepository.finishLesson', () => {
  it.each([[[]], [[1]], [[2]]])(
    'locks lesson 3 with lessons %j done',
    async (done) => {
      const { repo, into } = txRepo(state(done, false));
      await expect(repo.finishLesson('u', 7, 1, 3, [])).rejects.toMatchObject({
        status: 409,
        response: { code: 'lesson_locked' },
      });
      expect(into('lesson_results')).toBeUndefined();
      expect(into('caixas')).toBeUndefined();
    },
  );

  it('opens lesson 2 before lesson 1, storing its 25 for its caixa to show', async () => {
    const { repo, into } = txRepo(state([], false));
    await expect(repo.finishLesson('u', 7, 1, 2, [])).resolves.toMatchObject({
      sabedoria: 0,
      caixaId: 9,
    });
    expect(into('lesson_results')?.values.at(-1)).toBe(25);
  });

  it('does not lock a finished chapter and gives it no sabedoria', async () => {
    const { repo, into } = txRepo(state([1], true));
    await expect(repo.finishLesson('u', 7, 1, 3, [])).resolves.toMatchObject({
      sabedoria: 0,
      chapterDone: true,
    });
    expect(into('lesson_results')?.values).toContain(0);
  });

  it.each([
    [false, true],
    [true, false],
  ])(
    'first finish of lesson 1 with a life lost stores 20, shown by its caixa (studied %s, patinha %s)',
    async (studied, patinha) => {
      const { repo, into } = txRepo(state([], false, studied));
      expect(await repo.finishLesson('u', 7, 1, 1, [miss(2)])).toEqual({
        sabedoria: 0,
        patinha,
        caixaId: 9,
        chapterDone: false,
        experienceDone: false,
      });
      expect(into('lesson_results')?.values).toEqual([
        'u',
        7,
        1,
        1,
        { json: [miss(2)] },
        20,
      ]);
      expect(into('caixas')?.values).toEqual(['u', 'lesson:7:1:1']);
    },
  );

  it('gives nothing on a replay, and no caixa', async () => {
    const { repo, into } = txRepo({
      ...state([1], false),
      'into public.lesson_results': [],
    });
    expect(await repo.finishLesson('u', 7, 1, 1, [])).toEqual({
      sabedoria: 0,
      patinha: false,
      caixaId: null,
      chapterDone: false,
      experienceDone: false,
    });
    expect(into('caixas')).toBeUndefined();
    expect(into('lesson_replays')).toBeUndefined();
  });

  it.each([
    [30, -10],
    [3, -3],
  ])(
    'takes 5 per life lost on a replay, never more than the %i held (%i)',
    async (total, lost) => {
      const { repo, into } = txRepo({
        ...state([1], false),
        'into public.lesson_results': [],
        'sum(sabedoria)': [{ total }],
      });
      await expect(
        repo.finishLesson('u', 7, 1, 1, [miss(1), miss(2)]),
      ).resolves.toMatchObject({ sabedoria: lost, caixaId: null });
      expect(into('lesson_replays')?.values).toEqual(['u', 7, 1, 1, lost]);
    },
  );

  it('takes 5 per life lost, an exercise missed three times being three lives', async () => {
    const { repo, into } = txRepo(state([], false));
    await repo.finishLesson('u', 7, 1, 1, [miss(1)], 3);
    expect(into('lesson_results')?.values.at(-1)).toBe(10);
  });

  it('takes 5 per life lost on a replay too', async () => {
    const { repo, into } = txRepo({
      ...state([1], false),
      'into public.lesson_results': [],
      'sum(sabedoria)': [{ total: 50 }],
    });
    await repo.finishLesson('u', 7, 1, 1, [miss(1)], 3);
    expect(into('lesson_replays')?.values).toEqual(['u', 7, 1, 1, -15]);
  });

  it('records a first finish below 0 after continuing, capped at what is held', async () => {
    const { repo, into } = txRepo({
      ...state([], false),
      'sum(sabedoria)': [{ total: 4 }],
    });
    const missed = [1, 2, 3, 4, 5, 6, 7].map(miss);
    await expect(
      repo.finishLesson('u', 7, 1, 1, missed),
    ).resolves.toMatchObject({
      sabedoria: -4,
    });
    expect(into('lesson_results')?.values.at(-1)).toBe(-4);
  });

  it('finishes the chapter at lesson 3 with the distinct mistakes of its lessons', async () => {
    const { repo, into, calls } = txRepo({
      ...state([1, 2], false),
      'count(distinct': [{ mistakes: 2 }],
    });
    expect(await repo.finishLesson('u', 7, 1, 3, [miss(1)])).toEqual({
      sabedoria: 0,
      patinha: false,
      caixaId: 9,
      chapterDone: true,
      experienceDone: false,
    });
    expect(into('chapter_results')?.values).toEqual(['u', 7, 1, 2]);
    expect(
      calls.find((c) => c.sql.includes('count(distinct'))?.sql,
    ).not.toContain('r.lesson <');
    expect(into('experiences')?.values).toContain('u');
    // The lesson's caixa is its reward: the wallet is not touched.
    expect(calls.some((c) => c.sql.includes('update public.wallets'))).toBe(
      false,
    );
  });
});
describe('PathsRepository.finishChapter', () => {
  it.each([
    [45, 30],
    [0, 75],
    [75, 0],
    [-10, 75],
  ])(
    'with %i earned in lessons gives and stores %i sabedoria',
    async (earned, sabedoria) => {
      const { repo, into } = txRepo({ 'sum(sabedoria)': [{ earned }] });
      expect(await repo.finishChapter('u', 7, 1, 2, 1)).toEqual({
        sabedoria,
        peixinhos: 10,
        patinha: true,
        experienceDone: false,
      });
      expect(into('chapter_results')?.values).toEqual([
        'u',
        7,
        1,
        2,
        1,
        sabedoria,
      ]);
    },
  );

  it('gives nothing on a replay', async () => {
    const { repo, into } = txRepo({ 'into public.chapter_results': [] });
    expect(await repo.finishChapter('u', 7, 1, 2)).toEqual({
      sabedoria: 0,
      peixinhos: 0,
      patinha: false,
      experienceDone: false,
    });
    expect(into('experiences')).toBeUndefined();
  });

  it("ends the experience on the subject's last made chapter, with the journey's career", async () => {
    const { repo, into } = txRepo({ 'into public.experiences': [{}] });
    expect(await repo.finishChapter('u', 7, 1, 0)).toMatchObject({
      experienceDone: true,
    });
    expect(into('experiences')?.sql).toContain('j.discipline_id = d.id');
    expect(into('experiences')?.sql).toContain('gd.discipline_id = d.id');
  });
});
