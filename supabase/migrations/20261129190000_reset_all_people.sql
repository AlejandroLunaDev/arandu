-- Deletes every account that is not an NPC, with all its data (owner, 2026-11-29): the league starts again from 0 under
-- #178's ranges, the owner's account included. Every table keyed by a person goes with it (on delete cascade): sessions,
-- Arandu's chats, memories and facts, journeys, experiences, results, caixas, items, wallets, players and season claims.

-- Their Google sign-ins first (shop_promotions hangs from auth.users), as DELETE /me does.
delete from auth.users where id in (
  select i.user_id from auth.identities i join public.users u on u.google_sub = i.provider_id
  where i.provider = 'google' and not exists (select 1 from public.npcs n where n.user_id = u.id));

delete from public.users u where not exists (select 1 from public.npcs n where n.user_id = u.id);

-- NPCs start over in Calouro's row too; their sabedoria lives in npc_lessons, emptied by 20261129180000.
update public.players set league = 1, promoted_from = null, updated_at = now();
