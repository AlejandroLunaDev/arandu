-- Achievements are stored per person (#196): the catalog lists them, and a row in user_achievements is one earned.
-- The rules that earn them live in the API (progress.logic.ts); a new achievement is a row here plus its rule there.

create table public.achievements (
  code text primary key,
  name text not null,
  description text not null,
  position smallint not null unique
);

insert into public.achievements (code, name, description, position) values
  ('primeiro_capitulo', 'Primeiro capítulo', 'Termine seu primeiro capítulo.', 1),
  ('nenhum_novelo_perdido', 'Nenhum novelo perdido', 'Termine um capítulo sem errar nenhum exercício.', 2),
  ('semana_de_patinhas', 'Semana de patinhas', 'Estude 7 dias seguidos.', 3),
  ('primeiro_livro', 'Primeiro livro', 'Termine todos os capítulos de um livro.', 4),
  ('relampago', 'Relâmpago', 'Termine uma lição sem perder nenhuma vida.', 5),
  ('curiosidade_de_gato', 'Curiosidade de gato', 'Faça 10 perguntas ao Arandu sobre os cards.', 6);

-- No row means locked: an achievement is earned once and kept, whatever its rule becomes later.
create table public.user_achievements (
  user_id uuid not null references public.users (id) on delete cascade,
  achievement_code text not null references public.achievements (code),
  earned_at timestamptz not null default now(),
  primary key (user_id, achievement_code)
);

alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
revoke all on public.achievements, public.user_achievements from anon, authenticated;
