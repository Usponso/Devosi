-- Calendrier de l'avent : la case 24 donne aussi une carte exclusive, « Réveillon 2026 »
-- (n-2026-24, scripts/catalog/events.mjs). Les autres cases ne changent pas.

/** Contenu des cases */
create or replace function public._advent_doors()
returns table (day integer, coins integer, packs integer, special integer, rarity public.card_rarity, card_id text)
language sql
immutable
set search_path = ''
as $$
  select d.day, d.coins, d.packs, d.special, d.rarity::public.card_rarity, d.card_id
    from (values
      (1, 100, 0, 0, null, null),
      (2, 0, 1, 0, null, null),
      (3, 100, 0, 0, null, null),
      (4, 0, 2, 0, null, null),
      (5, 0, 0, 0, 'rare', null),
      (6, 0, 0, 1, null, null),
      (7, 150, 0, 0, null, null),
      (8, 0, 2, 0, null, null),
      (9, 150, 0, 0, null, null),
      (10, 0, 0, 0, 'epic', null),
      (11, 0, 2, 0, null, null),
      (12, 200, 0, 0, null, null),
      (13, 0, 0, 1, null, null),
      (14, 0, 2, 0, null, null),
      (15, 200, 0, 0, null, null),
      (16, 0, 3, 0, null, null),
      (17, 0, 0, 0, 'epic', null),
      (18, 250, 0, 0, null, null),
      (19, 0, 3, 0, null, null),
      (20, 0, 0, 0, 'legendary', null),
      (21, 250, 0, 0, null, null),
      (22, 0, 3, 0, null, null),
      (23, 300, 0, 0, null, null),
      (24, 0, 3, 1, null, 'n-2026-24'),
      (25, 0, 3, 2, null, 'n-2026')
    ) as d (day, coins, packs, special, rarity, card_id)
$$;
