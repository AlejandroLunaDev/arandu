-- League NPCs score with stored points, the way people do (#176). A job in the API writes each NPC's lesson-sized
-- steps of a round as they come due, and sabedoria reads them like a person's lessons. A step can grow later the same
-- day, when the room's people raise its target; it never shrinks.

create table public.npc_lessons (
  user_id uuid not null references public.npcs (user_id) on delete cascade,
  round date not null,
  step smallint not null check (step >= 0),
  sabedoria smallint not null check (sabedoria > 0),
  completed_at timestamptz not null,
  primary key (user_id, round, step)
);

alter table public.npc_lessons enable row level security;
revoke all on public.npc_lessons from anon, authenticated;
