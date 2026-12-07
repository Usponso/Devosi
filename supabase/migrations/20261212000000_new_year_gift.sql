-- =============================================================================
-- Nouvel An 2027 (heure de Paris) : un cadeau à ouvrir du 1er au 3 janvier inclus, une fois
-- par joueur : la carte exclusive n-2027 (scripts/catalog/events.mjs), 2 027 Pièces,
-- 1 pack spécial et 3 packs.
-- =============================================================================

/** Le cadeau du Nouvel An est-il ouvrable aujourd'hui ? */
create function public._new_year_open()
returns boolean
language sql
stable
set search_path = ''
as $$ select public._paris_today() between date '2027-01-01' and date '2027-01-03' $$;

/** Ouvre le cadeau du Nouvel An : { coins, packs, special, card, status } */
create function public.claim_new_year_gift()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public._require_user();
  p public.profiles := public._load_profile(uid);
  v_card constant text := 'n-2027';
  v_result json;
  is_new boolean;
begin
  if not public._new_year_open() then
    raise exception 'Pas de cadeau aujourd''hui' using errcode = 'P0001', hint = 'NO_GIFT';
  end if;
  insert into public.event_gifts (user_id, gift, card_id) values (uid, 'nouvel-an-2027', v_card) on conflict do nothing;
  if not found then
    raise exception 'Cadeau déjà ouvert' using errcode = 'P0001', hint = 'NEW_YEAR_OPENED';
  end if;

  insert into public.user_cards as uc (user_id, card_id)
  values (uid, v_card)
  on conflict (user_id, card_id) do update set count = uc.count + 1
  returning (uc.count = 1) into is_new;
  select json_build_object('id', c.id, 'rarity', c.rarity, 'is_new', is_new) into v_result
    from public.cards c where c.id = v_card;
  perform public._quest_progress(uid, 'card', 1, v_card, is_new);

  update public.profiles
     set coins = coins + 2027,
         bonus_packs = bonus_packs + 3,
         special_packs = special_packs + 1
   where user_id = uid
  returning * into p;

  return json_build_object('coins', 2027, 'packs', 3, 'special', 1, 'card', v_result, 'status', public._status_json(p));
end;
$$;

-- État de la réserve : `new_year` = { opened }, null hors de l'événement
alter function public._status_json(public.profiles) rename to _status_json_advent;

create function public._status_json(p public.profiles)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select (public._status_json_advent(p)::jsonb || jsonb_build_object(
    'new_year', case when public._new_year_open() then jsonb_build_object(
      'opened', exists (select 1 from public.event_gifts e where e.user_id = p.user_id and e.gift = 'nouvel-an-2027')
    ) end
  ))::json
$$;

-- Notification du 1er janvier (à partir de 11 h, heure de Paris)
alter function public.queue_scheduled_notifications() rename to _queue_scheduled_advent;

create function public.queue_scheduled_notifications()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._queue_scheduled_advent();
  if public._paris_today() = date '2027-01-01' and extract(hour from now() at time zone 'Europe/Paris') between 11 and 13 then
    perform public._notify(s.user_id, 'packs',
              public._tr(s.user_id, 'Bonne année 2027 !', 'Happy New Year 2027!'),
              public._tr(s.user_id, 'Ton cadeau du Nouvel An t''attend, avec une carte exclusive.',
                'Your New Year present is waiting, with an exclusive card.'),
              '/packs', 'nouvel-an-2027:' || s.user_id)
       from (select distinct user_id from public.push_subscriptions) s
      where not exists (select 1 from public.event_gifts e where e.user_id = s.user_id and e.gift = 'nouvel-an-2027');
  end if;
end;
$$;

revoke execute on function
  public._new_year_open(),
  public._status_json(public.profiles),
  public._status_json_advent(public.profiles),
  public._queue_scheduled_advent(),
  public.queue_scheduled_notifications()
  from public, anon, authenticated;
grant execute on function public.queue_scheduled_notifications() to service_role;

revoke execute on function public.claim_new_year_gift() from public, anon;
grant execute on function public.claim_new_year_gift() to authenticated;
