-- Every person's avatar is one of the web's 35 cat portraits (/img/npcs/<cat>.webp, the league NPCs' set), never their
-- Google photo (#183): nobody's real image shows in the league. A new user gets one at random; PUT /me/avatar picks
-- another. The list matches CatAvatar in packages/contracts.

create function public.random_cat_avatar() returns text
language sql volatile set search_path = '' as $$
  select '/img/npcs/' || (array[
    'apontador', 'atlas-aberto', 'biblioteca-viva', 'borracha-fiel', 'caderno-azul', 'cafe-e-livros', 'clipe-dourado',
    'coruja-noturna', 'dever-de-casa', 'estojo-cheio', 'eureka', 'fichamento', 'folha-pautada', 'giz-de-cera',
    'glossario', 'grifo-verde', 'hora-do-estudo', 'ideia-fixa', 'lapis-veloz', 'leitora-voraz', 'lousa-limpa',
    'lupa-curiosa', 'mapa-mental', 'marcador-roxo', 'marca-texto', 'nota-dez', 'pergunta-boa', 'ponto-e-virgula',
    'post-it-amarelo', 'prova-surpresa', 'rascunho', 'regua-e-compasso', 'resumo-bom', 'sublinhado', 'tinta-fresca'
  ])[1 + floor(random() * 35)::int] || '.webp'
$$;
revoke execute on function public.random_cat_avatar() from public, anon, authenticated;

-- The Google photos stored until now go: everyone without a cat gets one.
update public.users set avatar_url = public.random_cat_avatar()
where avatar_url is null or avatar_url !~ '^/img/npcs/[a-z-]+\.webp$';

alter table public.users
  alter column avatar_url set default public.random_cat_avatar(),
  alter column avatar_url set not null,
  add constraint users_avatar_is_a_cat check (avatar_url ~ '^/img/npcs/[a-z-]+\.webp$');
