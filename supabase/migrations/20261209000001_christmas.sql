-- =============================================================================
-- « Noël au paddock » 2026 (heure de Paris), un cadeau à déballer par jour :
--   24 décembre       · 3 packs
--   25 et 26 décembre · la carte exclusive n-2026 + 2 packs spéciaux + 3 packs
--                       (un seul cadeau : le 26 est là pour les retardataires)
-- La carte (scripts/catalog/events.mjs) ne sort jamais d'un pack ni de l'Atelier : après
-- l'événement, elle ne s'obtient plus que par échange.
-- =============================================================================

create table public.event_gifts (
  user_id uuid not null references auth.users (id) on delete cascade,
  gift text not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, gift)
);
-- Accès uniquement via les fonctions ci-dessous
alter table public.event_gifts enable row level security;
revoke all on public.event_gifts from anon, authenticated;

/** Date du jour à Paris */
create function public._paris_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Europe/Paris')::date $$;

/** Cadeau de Noël du moment (aucune ligne hors de l'événement) */
create function public._christmas_gift()
returns table (gift text, day integer, packs integer, special integer, card_id text)
language sql
stable
set search_path = ''
as $$
  select g.gift, g.day, g.packs, g.special, g.card_id
    from (values
      ('noel-2026-24', 24, 3, 0, null::text, date '2026-12-24', date '2026-12-24'),
      ('noel-2026-25', 25, 3, 2, 'n-2026', date '2026-12-25', date '2026-12-26')
    ) as g (gift, day, packs, special, card_id, first_day, last_day)
   where public._paris_today() between g.first_day and g.last_day
$$;

/** Déballe le cadeau du moment : { day, packs, special, card, status } */
create function public.claim_christmas_gift()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public._require_user();
  p public.profiles := public._load_profile(uid);
  g record;
  v_card json;
  is_new boolean;
begin
  select * into g from public._christmas_gift();
  if g.gift is null then
    raise exception 'Pas de cadeau aujourd''hui' using errcode = 'P0001', hint = 'NO_GIFT';
  end if;
  insert into public.event_gifts (user_id, gift) values (uid, g.gift) on conflict do nothing;
  if not found then
    raise exception 'Cadeau déjà déballé' using errcode = 'P0001', hint = 'GIFT_OPENED';
  end if;

  if g.card_id is not null then
    insert into public.user_cards as uc (user_id, card_id)
    values (uid, g.card_id)
    on conflict (user_id, card_id) do update set count = uc.count + 1
    returning (uc.count = 1) into is_new;
    select json_build_object('id', c.id, 'rarity', c.rarity, 'is_new', is_new) into v_card
      from public.cards c where c.id = g.card_id;
    perform public._quest_progress(uid, 'card', 1, g.card_id, is_new);
  end if;

  update public.profiles
     set bonus_packs = bonus_packs + g.packs,
         special_packs = special_packs + g.special
   where user_id = uid
  returning * into p;

  return json_build_object('day', g.day, 'packs', g.packs, 'special', g.special, 'card', v_card,
                           'status', public._status_json(p));
end;
$$;

-- -----------------------------------------------------------------------------
-- État de la réserve : cadeau du moment, { day, opened } (null hors de l'événement)
-- -----------------------------------------------------------------------------
alter function public._status_json(public.profiles) rename to _status_json_fantasy;

create function public._status_json(p public.profiles)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select (public._status_json_fantasy(p)::jsonb || jsonb_build_object(
    'christmas', (
      select jsonb_build_object(
               'day', g.day,
               'opened', exists (select 1 from public.event_gifts e where e.user_id = p.user_id and e.gift = g.gift)
             )
        from public._christmas_gift() g
    )
  ))::json
$$;

-- -----------------------------------------------------------------------------
-- Tirages et fabrication : jamais une carte d'événement. Les fonctions existantes excluent
-- déjà les affiches ; on complète cette condition dans chacune, sans les recopier.
-- -----------------------------------------------------------------------------
do $$
declare
  f regprocedure;
  def text;
  patched text;
begin
  foreach f in array array[
    'public.open_pack(boolean)',
    'public._trade_up_base(public.card_rarity)',
    'public.open_welcome_pack(text)',
    'public.open_mystery_card(integer)',
    'public._missing_obtainable(uuid)',
    'public._can_craft_missing(uuid)'
  ]::regprocedure[] loop
    def := pg_get_functiondef(f);
    patched := replace(def, 'c.type <> ''poster''', 'c.type not in (''poster'', ''event'')');
    patched := replace(patched, 'c.type not in (''poster'', ''playing_card'')', 'c.type not in (''poster'', ''playing_card'', ''event'')');
    if patched = def then
      raise exception 'Condition sur les affiches introuvable dans %', f;
    end if;
    execute patched;
  end loop;
end;
$$;

alter function public.craft_card(text) rename to _craft_card_checked;

create function public.craft_card(p_card text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.cards where id = p_card and type = 'event') then
    raise exception 'Carte d''événement : impossible à fabriquer' using errcode = 'P0001', hint = 'EVENT_NOT_CRAFTABLE';
  end if;
  return public._craft_card_checked(p_card);
end;
$$;

-- -----------------------------------------------------------------------------
-- Notification du 25 décembre au matin (à partir de 9 h, heure de Paris)
-- -----------------------------------------------------------------------------
alter function public.queue_scheduled_notifications() rename to _queue_scheduled_login;

create function public.queue_scheduled_notifications()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._queue_scheduled_login();
  if public._paris_today() = date '2026-12-25' and extract(hour from now() at time zone 'Europe/Paris') between 9 and 11 then
    perform public._notify(s.user_id, 'packs',
              public._tr(s.user_id, 'Joyeux Noël !', 'Merry Christmas!'),
              public._tr(s.user_id, 'La carte Noël 2026 et 5 packs t''attendent au pied du sapin.',
                'The Christmas 2026 card and 5 packs are waiting under the tree.'),
              '/packs', 'noel-2026:' || s.user_id)
       from (select distinct user_id from public.push_subscriptions) s
      where not exists (select 1 from public.event_gifts e where e.user_id = s.user_id and e.gift = 'noel-2026-25');
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Droits
-- -----------------------------------------------------------------------------
revoke execute on function
  public._paris_today(),
  public._christmas_gift(),
  public._status_json(public.profiles),
  public._status_json_fantasy(public.profiles),
  public._craft_card_checked(text),
  public._queue_scheduled_login(),
  public.queue_scheduled_notifications()
  from public, anon, authenticated;
grant execute on function public.queue_scheduled_notifications() to service_role;

revoke execute on function public.claim_christmas_gift(), public.craft_card(text) from public, anon;
grant execute on function public.claim_christmas_gift(), public.craft_card(text) to authenticated;
