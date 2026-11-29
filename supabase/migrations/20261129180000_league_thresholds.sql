-- Leagues as ranges of total sabedoria (#178): sabedoria goes up with lessons and down with lives lost, and the league
-- is the range a player's total is in, so the daily rooms of #172 and the NPC rounds of #176 go away.

-- A lesson finished the first time records 25 - 5 per life lost, below 0 after continuing with the currency.
alter table public.lesson_results drop constraint lesson_results_sabedoria_check;

-- A replayed lesson gives nothing, and each life lost in it takes 5: one row per replay that lost any.
create table public.lesson_replays (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  discipline_id bigint not null references public.disciplines (id) on delete cascade,
  topic smallint not null check (topic >= 0),
  lesson smallint not null check (lesson between 1 and 3),
  sabedoria smallint not null check (sabedoria < 0),
  completed_at timestamptz not null default now()
);
create index lesson_replays_user on public.lesson_replays (user_id);
create index lesson_replays_discipline on public.lesson_replays (discipline_id);

-- NPC lessons are no longer steps of a round: the league job writes one row per lesson an NPC plays, won or lost.
drop table public.npc_lessons;
create table public.npc_lessons (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.npcs (user_id) on delete cascade,
  sabedoria smallint not null check (sabedoria <> 0),
  completed_at timestamptz not null default now()
);
create index npc_lessons_user on public.npc_lessons (user_id);

-- The league an NPC wanders around, spread evenly over the six (35 NPCs: 6, 6, 6, 6, 6, 5).
alter table public.npcs add column home smallint check (home between 1 and 6);
update public.npcs n set home = t.home
from (select user_id, ntile(6) over (order by md5(user_id::text)) as home from public.npcs) t
where t.user_id = n.user_id;
alter table public.npcs alter column home set not null;
comment on column public.npcs.personality is 'Not read since #178: NPCs follow a seeded wave around their home league.';

drop table public.league_members, public.league_rounds;
comment on column public.players.league is
  'The league last shown to the person, from their total sabedoria (#178); not kept for NPCs.';

alter table public.lesson_replays enable row level security;
alter table public.npc_lessons enable row level security;
revoke all on public.lesson_replays, public.npc_lessons from anon, authenticated;
