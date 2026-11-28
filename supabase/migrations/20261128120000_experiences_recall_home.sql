-- #170: Arandu knows the person. The experiences they finished (a subject's made chapters, with the career they were
-- trying), what they said kept for recall by meaning, the home conversation and the feedback read from it, and the
-- switch that stops Arandu from learning and recalling. RLS is on with no policies: only the API reads and writes them.

create extension if not exists vector with schema extensions;

-- One row per person and subject, written when its last made chapter is finished. The career and course are the
-- journey's at that moment when the subject is the journey's or in that career's grid, null otherwise; a catalog reload
-- clears them, never the row.
create table public.experiences (
  user_id uuid not null references public.users (id) on delete cascade,
  discipline_id bigint not null references public.disciplines (id) on delete cascade,
  profession_slug text references public.professions (slug) on delete set null on update cascade,
  course_id bigint references public.courses (id) on delete set null,
  completed_at timestamptz not null default now(),
  primary key (user_id, discipline_id)
);

-- Off: Arandu stops folding sessions into facts, embedding and recalling. The profile they confirmed stays in use.
alter table public.arandu_memories add column enabled boolean not null default true;

alter table public.arandu_sessions drop constraint arandu_sessions_kind_check;
alter table public.arandu_sessions add constraint arandu_sessions_kind_check
  check (kind in ('onboarding', 'career', 'choosing', 'home'));

-- What the person wrote to Arandu, with its embedding (baai/bge-m3, 1024 dimensions, half precision to halve the size).
-- shortcut: no vector index; a person's own rows are few, so the search scans them exactly. Add HNSW past ~10k per person.
create table public.arandu_recall (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 4000),
  embedding extensions.halfvec(1024) not null,
  created_at timestamptz not null default now()
);

create index arandu_recall_user on public.arandu_recall (user_id, id);

-- What a home conversation told the team about the experience; each turn fills what it learned, never erases.
create table public.arandu_feedback (
  session_id uuid primary key references public.arandu_sessions (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  difficulty text check (difficulty in ('facil', 'justo', 'dificil')),
  variety text check (variety in ('pouca', 'boa')),
  liking text check (liking in ('gosta', 'neutro', 'nao_gosta')),
  quote text check (char_length(quote) between 1 and 300),
  updated_at timestamptz not null default now()
);

-- The subjects already finished before this table: every made chapter (as the API's madeChapters, up to 2) done.
insert into public.experiences (user_id, discipline_id, profession_slug, course_id, completed_at)
select r.user_id, r.discipline_id, max(j.profession_slug), max(j.course_id), max(r.completed_at)
from public.chapter_results r
join public.disciplines d on d.id = r.discipline_id
cross join lateral (select least(coalesce((
    select min(g.t)::int from generate_series(0, cardinality(coalesce(d.topics, '{}')) - 1) g(t)
    where not exists (
      select 1 from public.chapter_contents s
      where s.discipline_id = d.id and s.topic = g.t and s.topic_text = d.topics[g.t + 1])
  ), cardinality(coalesce(d.topics, '{}'))), 2) as made) m
left join public.journeys j on j.user_id = r.user_id and (j.discipline_id = d.id or exists (
  select 1 from public.career_grids g join public.professions p on p.id = g.profession_id
  join public.curriculum_subjects cs on cs.source_id = g.source_id
  join public.grid_disciplines gd on gd.curriculum_subject_id = cs.id
  where p.slug = j.profession_slug and gd.discipline_id = d.id))
where r.topic < m.made
group by r.user_id, r.discipline_id, m.made
having m.made > 0 and count(distinct r.topic) >= m.made;

create index experiences_discipline on public.experiences (discipline_id);
create index arandu_feedback_user on public.arandu_feedback (user_id);

alter table public.experiences enable row level security;
alter table public.arandu_recall enable row level security;
alter table public.arandu_feedback enable row level security;

revoke all on public.experiences, public.arandu_recall, public.arandu_feedback from anon, authenticated;
