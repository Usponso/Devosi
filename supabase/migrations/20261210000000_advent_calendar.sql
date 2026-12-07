-- =============================================================================
-- Calendrier de l'avent 2026 (heure de Paris) : une case par jour du 1er au 25 décembre,
-- toutes rattrapables jusqu'au 26 inclus. Il remplace le cadeau unique des 24 et 25
-- (migration 20261209000001_christmas). Le contenu d'une case n'est envoyé au joueur
-- qu'une fois ouverte.
-- Cases « carte » : en priorité une carte de la rareté que le joueur n'a pas encore, parmi
-- celles des packs (ni édition, ni affiche, ni vitrail numéroté, ni carte d'événement).
-- =============================================================================

-- Carte reçue, pour la remontrer dans la case ouverte
alter table public.event_gifts add column card_id text references public.cards (id) on delete set null;

/** Dernière case ouvrable aujourd'hui (1 à 25), null hors du calendrier */
create function public._advent_day()
returns integer
language sql
stable
set search_path = ''
as $$
  select case when d between date '2026-12-01' and date '2026-12-26' then least(25, extract(day from d)::int) end
    from (select public._paris_today() as d) t
$$;

/** Contenu des cases */
create function public._advent_doors()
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
      (24, 0, 3, 1, null, null),
      (25, 0, 3, 2, null, 'n-2026')
    ) as d (day, coins, packs, special, rarity, card_id)
$$;

/** Ouvre une case : { day, coins, packs, special, card, status } */
create function public.open_advent_door(p_day integer)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public._require_user();
  p public.profiles := public._load_profile(uid);
  d record;
  v_card text;
  v_result json;
  is_new boolean;
begin
  select * into d from public._advent_doors() x where x.day = p_day and x.day <= public._advent_day();
  if d.day is null then
    raise exception 'Case encore fermée' using errcode = 'P0001', hint = 'DOOR_CLOSED';
  end if;

  v_card := d.card_id;
  if d.rarity is not null then
    select c.id into v_card from public.cards c
     where c.rarity = d.rarity and c.edition_of is null and c.type not in ('poster', 'event') and c.print_run is null
     order by exists (select 1 from public.user_cards uc where uc.user_id = uid and uc.card_id = c.id), random()
     limit 1;
  end if;

  insert into public.event_gifts (user_id, gift, card_id) values (uid, 'avent-2026-' || d.day, v_card) on conflict do nothing;
  if not found then
    raise exception 'Case déjà ouverte' using errcode = 'P0001', hint = 'GIFT_OPENED';
  end if;

  if v_card is not null then
    insert into public.user_cards as uc (user_id, card_id)
    values (uid, v_card)
    on conflict (user_id, card_id) do update set count = uc.count + 1
    returning (uc.count = 1) into is_new;
    select json_build_object('id', c.id, 'rarity', c.rarity, 'is_new', is_new) into v_result
      from public.cards c where c.id = v_card;
    perform public._quest_progress(uid, 'card', 1, v_card, is_new);
  end if;

  update public.profiles
     set coins = coins + d.coins,
         bonus_packs = bonus_packs + d.packs,
         special_packs = special_packs + d.special
   where user_id = uid
  returning * into p;

  return json_build_object('day', d.day, 'coins', d.coins, 'packs', d.packs, 'special', d.special,
                           'card', v_result, 'status', public._status_json(p));
end;
$$;

-- -----------------------------------------------------------------------------
-- État de la réserve : `advent` = { day, doors : cases ouvertes et leur contenu }, null hors
-- du calendrier. Remplace `christmas`.
-- -----------------------------------------------------------------------------
create or replace function public._status_json(p public.profiles)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select (public._status_json_fantasy(p)::jsonb || jsonb_build_object(
    'advent', case when public._advent_day() is not null then jsonb_build_object(
      'day', public._advent_day(),
      'doors', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'day', d.day, 'coins', d.coins, 'packs', d.packs, 'special', d.special, 'card', e.card_id
               ) order by d.day), '[]')
          from public.event_gifts e
          join public._advent_doors() d on e.gift = 'avent-2026-' || d.day
         where e.user_id = p.user_id
      )
    ) end
  ))::json
$$;

-- -----------------------------------------------------------------------------
-- Notifications des 24 et 25 décembre au matin (à partir de 9 h, heure de Paris)
-- -----------------------------------------------------------------------------
create or replace function public.queue_scheduled_notifications()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day int := case public._paris_today() when date '2026-12-24' then 24 when date '2026-12-25' then 25 end;
begin
  perform public._queue_scheduled_login();
  if v_day is not null and extract(hour from now() at time zone 'Europe/Paris') between 9 and 11 then
    perform public._notify(s.user_id, 'packs',
              case v_day
                when 24 then public._tr(s.user_id, 'C''est le réveillon !', 'It''s Christmas Eve!')
                else public._tr(s.user_id, 'Joyeux Noël !', 'Merry Christmas!')
              end,
              case v_day
                when 24 then public._tr(s.user_id, 'La case 24 de ton calendrier de l''avent t''attend.',
                  'Door 24 of your advent calendar is waiting for you.')
                else public._tr(s.user_id, 'La plus belle case du calendrier t''attend, avec une carte exclusive.',
                  'The best door of the calendar is waiting for you, with an exclusive card.')
              end,
              '/avent', 'avent-2026-' || v_day || ':' || s.user_id)
       from (select distinct user_id from public.push_subscriptions) s
      where not exists (select 1 from public.event_gifts e where e.user_id = s.user_id and e.gift = 'avent-2026-' || v_day);
  end if;
end;
$$;

drop function public.claim_christmas_gift();
drop function public._christmas_gift();

revoke execute on function public._advent_day(), public._advent_doors() from public, anon, authenticated;
revoke execute on function public.open_advent_door(integer) from public, anon;
grant execute on function public.open_advent_door(integer) to authenticated;
