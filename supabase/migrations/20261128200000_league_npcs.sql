-- League NPCs and the league registry (#172).
-- NPCs are 35 players made by the team and shared by everyone: real users with their own email (never deliverable) and
-- a stored personality that apps/api/src/modules/game/league.balance.ts plays. They never sign in, and no automatic
-- cleanup of users without a Google identity touches them; the team deletes one only on purpose, by a migration.

create table public.npcs (
  user_id uuid primary key references public.users (id) on delete cascade,
  personality text not null check (personality in ('steady', 'streaky', 'fader', 'closer', 'spiky'))
);

-- Every room of every round: the people who read the league that round and the NPCs that filled it. Points and
-- positions are written when the round is settled.
create table public.league_members (
  round date not null,
  user_id uuid not null references public.users (id) on delete cascade,
  league smallint not null check (league between 1 and 6),
  room smallint not null check (room >= 1),
  sabedoria int,
  position smallint,
  primary key (round, user_id)
);

-- A round's rooms are settled once, by the first league read after it ends.
create table public.league_rounds (
  round date primary key,
  settled_at timestamptz not null default now()
);

alter table public.npcs enable row level security;
alter table public.league_members enable row level security;
alter table public.league_rounds enable row level security;
revoke all on public.npcs, public.league_members, public.league_rounds from anon, authenticated;

-- A demotion is shown the way a promotion is: the column now holds the league of any move not seen yet.
alter table public.players drop constraint players_promoted_from_check,
  add constraint players_promoted_from_check check (promoted_from between 1 and 6);
comment on column public.players.promoted_from is
  'A league move the person has not seen yet: the league they moved from (lower: a promotion, higher: a demotion).';
comment on column public.players.league_week is 'Not read since #172: rounds are settled through league_rounds.';

with npc (nickname, email, personality, league) as (
  values
    ('Coruja Noturna', 'coruja-noturna@npc.arandu.invalid', 'steady', 1),
    ('Lápis Veloz', 'lapis-veloz@npc.arandu.invalid', 'streaky', 1),
    ('Marca-Texto', 'marca-texto@npc.arandu.invalid', 'fader', 1),
    ('Nota Dez', 'nota-dez@npc.arandu.invalid', 'closer', 1),
    ('Café e Livros', 'cafe-e-livros@npc.arandu.invalid', 'spiky', 1),
    ('Pergunta Boa', 'pergunta-boa@npc.arandu.invalid', 'steady', 1),
    ('Caderno Azul', 'caderno-azul@npc.arandu.invalid', 'streaky', 2),
    ('Leitora Voraz', 'leitora-voraz@npc.arandu.invalid', 'fader', 2),
    ('Rascunho', 'rascunho@npc.arandu.invalid', 'closer', 2),
    ('Ideia Fixa', 'ideia-fixa@npc.arandu.invalid', 'spiky', 2),
    ('Sublinhado', 'sublinhado@npc.arandu.invalid', 'steady', 2),
    ('Ponto e Vírgula', 'ponto-e-virgula@npc.arandu.invalid', 'streaky', 2),
    ('Fichamento', 'fichamento@npc.arandu.invalid', 'fader', 3),
    ('Biblioteca Viva', 'biblioteca-viva@npc.arandu.invalid', 'closer', 3),
    ('Régua e Compasso', 'regua-e-compasso@npc.arandu.invalid', 'spiky', 3),
    ('Mapa Mental', 'mapa-mental@npc.arandu.invalid', 'steady', 3),
    ('Post-it Amarelo', 'post-it-amarelo@npc.arandu.invalid', 'streaky', 3),
    ('Prova Surpresa', 'prova-surpresa@npc.arandu.invalid', 'fader', 3),
    ('Borracha Fiel', 'borracha-fiel@npc.arandu.invalid', 'closer', 4),
    ('Clipe Dourado', 'clipe-dourado@npc.arandu.invalid', 'spiky', 4),
    ('Estojo Cheio', 'estojo-cheio@npc.arandu.invalid', 'steady', 4),
    ('Resumo Bom', 'resumo-bom@npc.arandu.invalid', 'streaky', 4),
    ('Lupa Curiosa', 'lupa-curiosa@npc.arandu.invalid', 'fader', 4),
    ('Giz de Cera', 'giz-de-cera@npc.arandu.invalid', 'closer', 4),
    ('Tinta Fresca', 'tinta-fresca@npc.arandu.invalid', 'spiky', 5),
    ('Folha Pautada', 'folha-pautada@npc.arandu.invalid', 'steady', 5),
    ('Atlas Aberto', 'atlas-aberto@npc.arandu.invalid', 'streaky', 5),
    ('Eureka', 'eureka@npc.arandu.invalid', 'fader', 5),
    ('Dever de Casa', 'dever-de-casa@npc.arandu.invalid', 'closer', 5),
    ('Marcador Roxo', 'marcador-roxo@npc.arandu.invalid', 'spiky', 5),
    ('Lousa Limpa', 'lousa-limpa@npc.arandu.invalid', 'steady', 6),
    ('Apontador', 'apontador@npc.arandu.invalid', 'streaky', 6),
    ('Glossário', 'glossario@npc.arandu.invalid', 'fader', 6),
    ('Grifo Verde', 'grifo-verde@npc.arandu.invalid', 'closer', 6),
    ('Hora do Estudo', 'hora-do-estudo@npc.arandu.invalid', 'spiky', 6)
),
made as (
  -- Each NPC's avatar is an image of the web, named after its email.
  insert into public.users (email, name, avatar_url)
  select email, nickname, '/img/npcs/' || split_part(email, '@', 1) || '.webp' from npc returning id, email
),
played as (
  insert into public.players (user_id, nickname, league, league_week)
  select m.id, n.nickname, n.league, current_date from made m join npc n using (email)
)
insert into public.npcs (user_id, personality)
select m.id, n.personality from made m join npc n using (email);

-- The guest cleanup of 20261121120000, now skipping NPCs.
select cron.unschedule('delete-stale-guests');

select cron.schedule(
  'delete-stale-guests',
  '15 6 * * *',
  $$delete from public.users u where u.google_sub is null and u.last_seen_at < now() - interval '30 days'
      and not exists (select 1 from public.npcs n where n.user_id = u.id);
    delete from public.sessions where revoked_at < now() - interval '7 days' or expires_at < now();
    delete from public.session_refresh_tokens where revoked_at < now() - interval '7 days'$$
);
