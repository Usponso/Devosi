-- =============================================================================
-- Quêtes adaptées à la collection.
--
-- Un joueur à qui il manque moins de 20 cartes obtenables (hors éditions, affiches et
-- vitraux numérotés) ne tire plus les quêtes « nouvelles cartes », devenues quasi
-- impossibles. Elles sont remplacées par des quêtes de fin de partie, aux mêmes
-- récompenses :
--   facile    · Obtenir 5 doublons
--   moyenne   · Conclure un échange avec un ami (seulement s'il a un ami avec qui la
--               limite de 3 échanges sur 7 jours n'est pas atteinte, et s'il lui reste
--               des échanges aujourd'hui)
--   difficile · Obtenir 2 doublons Épique ou mieux
-- « Fabriquer une carte » n'est tirée que s'il reste une carte manquante fabricable.
-- Les quêtes déjà tirées aujourd'hui ne changent pas (la relance utilise les nouvelles règles).
-- =============================================================================

create or replace function public._quest_pool()
returns table (id text, tier smallint, kind text, target integer, param text, coins integer, packs integer)
language sql
immutable
set search_path = ''
as $$
  select * from (values
    ('open-3', 1::smallint, 'open', 3, null, 50, 0),
    ('recycle-5', 1::smallint, 'recycle', 5, null, 50, 0),
    ('new-2', 1::smallint, 'new', 2, null, 50, 0),
    ('cards-15', 1::smallint, 'cards', 15, null, 50, 0),
    ('gp-2', 1::smallint, 'type', 2, 'gp', 50, 0),
    ('driver-3', 1::smallint, 'type', 3, 'driver', 50, 0),
    ('team-cards-1', 1::smallint, 'type', 1, 'team', 50, 0),
    ('dupes-5', 1::smallint, 'dupe', 5, null, 50, 0),
    ('rare-1', 2::smallint, 'rarity', 1, 'rare', 100, 0),
    ('craft-1', 2::smallint, 'craft', 1, null, 100, 0),
    ('team-1', 2::smallint, 'team', 1, null, 100, 0),
    ('decade-1', 2::smallint, 'decade', 1, null, 100, 0),
    ('new-5', 2::smallint, 'new', 5, null, 100, 0),
    ('moment-1', 2::smallint, 'type', 1, 'moment', 100, 0),
    ('recycle-15', 2::smallint, 'recycle', 15, null, 100, 0),
    ('trade-1', 2::smallint, 'trade', 1, null, 100, 0),
    ('epic-1', 3::smallint, 'rarity', 1, 'epic', 0, 1),
    ('tradeup-1', 3::smallint, 'trade_up', 1, null, 0, 1),
    ('open-8', 3::smallint, 'open', 8, null, 0, 1),
    ('upgrade-1', 3::smallint, 'upgrade', 1, null, 0, 1),
    ('new-10', 3::smallint, 'new', 10, null, 0, 1),
    ('dupes-epic-2', 3::smallint, 'dupe_rarity', 2, 'epic', 0, 1)
  ) as q (id, tier, kind, target, param, coins, packs)
$$;

/** Seuil de « collection presque complète » : cartes obtenables encore manquantes */
create or replace function public._endgame_missing()
returns integer
language sql
immutable
set search_path = ''
as $$ select 20 $$;

/** Cartes obtenables (packs ou Atelier) que le joueur n'a pas encore */
create or replace function public._missing_obtainable(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.cards c
   where c.edition_of is null and c.type <> 'poster' and c.print_run is null
     and not exists (select 1 from public.user_cards uc where uc.user_id = p_user and uc.card_id = c.id)
$$;

/** Reste-t-il au joueur une carte manquante qu'il peut fabriquer à l'Atelier ? */
create or replace function public._can_craft_missing(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cards c
     where c.edition_of is null and c.type not in ('poster', 'playing_card') and c.print_run is null
       and not exists (select 1 from public.user_cards uc where uc.user_id = p_user and uc.card_id = c.id)
  )
$$;

/** Le joueur peut-il encore conclure un échange aujourd'hui (limites du jour et par ami) ? */
create or replace function public._can_trade_today(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public._trades_today(p_user) < public._trade_setting('daily')
     and exists (
       select 1 from public.friendships f
        where f.accepted_at is not null and (f.requester = p_user or f.addressee = p_user)
          and public._pair_trades(p_user, case when f.requester = p_user then f.addressee else f.requester end)
              < public._trade_setting('pair_weekly')
     )
$$;

/** Quête au hasard d'une difficulté, hors de celles déjà prises et de celles impossibles pour ce joueur */
create or replace function public._pick_quest(p_tier smallint, p_exclude text[], p_user uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_endgame boolean := public._missing_obtainable(p_user) < public._endgame_missing();
  v_craft boolean := public._can_craft_missing(p_user);
  v_trade boolean := v_endgame and public._can_trade_today(p_user);
  v_id text;
begin
  select q.id into v_id from public._quest_pool() q
   where q.tier = p_tier and not (q.id = any (coalesce(p_exclude, '{}')))
     and (q.kind <> 'team' or exists (
       select 1 from public.cards c where c.team is not null
        group by c.team having count(*) >= 80
     ))
     and case q.kind
       when 'new' then not v_endgame
       when 'dupe' then v_endgame
       when 'dupe_rarity' then v_endgame
       when 'trade' then v_trade
       when 'craft' then v_craft
       else true
     end
   order by random() limit 1;
  return v_id;
end;
$$;

drop function public._pick_quest(smallint, text[]);

/** Tire les 4 quêtes du jour si ce n'est pas déjà fait (et oublie celles des jours passés) */
create or replace function public._ensure_quests(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  tiers smallint[] := '{1,1,2,3}';
  picked text[] := '{}';
  v_id text;
  d record;
begin
  if exists (select 1 from public.user_quests where user_id = p_user and day = current_date) then
    return;
  end if;
  delete from public.user_quests where user_id = p_user and day < current_date;

  for i in 1..4 loop
    v_id := public._pick_quest(tiers[i], picked, p_user);
    picked := picked || v_id;
    select * into d from public._quest_pool() q where q.id = v_id;
    insert into public.user_quests (user_id, day, slot, quest_id, param, target)
    values (p_user, current_date, i, v_id, public._quest_param(p_user, d.kind, d.param), d.target)
    on conflict do nothing;
  end loop;
end;
$$;

/** Remplace une quête non récupérée par une autre de même difficulté (1 fois par jour) */
create or replace function public.reroll_quest(p_slot int)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public._require_user();
  p public.profiles := public._load_profile(uid);
  cur record;
  v_id text;
  d record;
begin
  perform public._ensure_quests(uid);
  if p.quest_rerolled_day = current_date then
    raise exception 'Relance déjà utilisée aujourd''hui' using errcode = 'P0001', hint = 'REROLL_USED';
  end if;
  select uq.claimed_at, pool.tier into cur
    from public.user_quests uq
    join public._quest_pool() pool on pool.id = uq.quest_id
   where uq.user_id = uid and uq.day = current_date and uq.slot = p_slot;
  if not found then
    raise exception 'Quête inconnue' using errcode = 'P0001', hint = 'QUEST_UNKNOWN';
  end if;
  if cur.claimed_at is not null then
    raise exception 'Récompense déjà récupérée' using errcode = 'P0001', hint = 'QUEST_CLAIMED';
  end if;

  v_id := public._pick_quest(cur.tier, array(
    select quest_id from public.user_quests where user_id = uid and day = current_date
  ), uid);
  select * into d from public._quest_pool() q where q.id = v_id;
  update public.user_quests
     set quest_id = v_id, param = public._quest_param(uid, d.kind, d.param), target = d.target, progress = 0
   where user_id = uid and day = current_date and slot = p_slot;
  update public.profiles set quest_rerolled_day = current_date where user_id = uid;

  return public.my_quests();
end;
$$;

/**
 * Fait avancer les quêtes du jour. `p_kind` : open, recycle, craft, trade_up, upgrade, trade,
 * ou card (une carte obtenue : `p_card`, `p_new` si c'est une nouvelle carte, sinon un doublon).
 */
create or replace function public._quest_progress(p_user uuid, p_kind text, p_amount integer,
  p_card text default null, p_new boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cards;
begin
  if p_user is null or coalesce(p_amount, 0) < 1 then
    return;
  end if;
  perform public._ensure_quests(p_user);
  if p_kind = 'card' then
    select * into c from public.cards where id = p_card;
  end if;

  update public.user_quests q
     set progress = least(q.target, q.progress + p_amount)
    from public._quest_pool() d
   where q.user_id = p_user and q.day = current_date and q.claimed_at is null
     and q.progress < q.target and d.id = q.quest_id
     -- CASE (et non OR) : le paramètre n'est converti que pour le bon type de quête
     and case
       when p_kind <> 'card' then d.kind = p_kind
       else case d.kind
         when 'cards' then true
         when 'new' then p_new
         when 'dupe' then not p_new
         when 'dupe_rarity' then not p_new and c.rarity >= q.param::public.card_rarity
         when 'type' then q.param = c.type::text
         when 'rarity' then c.rarity >= q.param::public.card_rarity
         when 'team' then q.param = c.team
         when 'decade' then c.year between q.param::int and q.param::int + 9
         else false
       end
     end;
end;
$$;

/** Échange accepté : la quête « échange » avance pour les deux joueurs */
create or replace function public._trade_quest_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._quest_progress(new.from_user, 'trade', 1);
  perform public._quest_progress(new.to_user, 'trade', 1);
  return new;
end;
$$;

create trigger trades_quest_progress
  after update of status on public.trades
  for each row
  when (new.status = 'accepted' and old.status is distinct from 'accepted')
  execute function public._trade_quest_progress();

revoke execute on function public._endgame_missing(), public._missing_obtainable(uuid),
  public._can_craft_missing(uuid), public._can_trade_today(uuid),
  public._pick_quest(smallint, text[], uuid), public._trade_quest_progress()
  from public, anon, authenticated;
