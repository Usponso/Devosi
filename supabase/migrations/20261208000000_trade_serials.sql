-- Échanges : les cartes numérotées affichent leurs vrais numéros. friend_cards donne les numéros
-- de l'ami ; my_trades donne, pour les propositions en attente, le numéro qui partirait
-- (le plus élevé du donneur, comme dans _move_trade_card).

/** Numéro qui partirait pour chaque carte numérotée d'une liste : { card_id: numéro } */
create function public._trade_serials(p_owner uuid, p_cards text[])
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(json_object_agg(s.card_id, s.serial), '{}')
    from (
      select card_id, max(serial) as serial from public.card_serials
       where user_id = p_owner and card_id = any (p_cards)
       group by card_id
    ) s
$$;

create or replace function public.my_trades()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public._require_user();
begin
  perform public._expire_trades(uid);
  return json_build_object(
    'trades', coalesce((
      select json_agg(json_build_object(
               'id', t.id,
               'direction', case when t.from_user = uid then 'sent' else 'received' end,
               'other', o.username,
               'other_avatar', o.avatar_card,
               'other_team', o.team,
               'give', t.give,
               'take', t.take,
               'give_serials', case when t.status = 'pending' then public._trade_serials(t.from_user, t.give) end,
               'take_serials', case when t.status = 'pending' then public._trade_serials(t.to_user, t.take) end,
               'status', t.status,
               'created_at', t.created_at,
               'expires_at', t.expires_at,
               'resolved_at', t.resolved_at
             ) order by coalesce(t.resolved_at, t.created_at) desc)
        from (
          select * from public.trades
           where (from_user = uid or to_user = uid)
             and (status = 'pending' or resolved_at > now() - interval '30 days')
           order by coalesce(resolved_at, created_at) desc
           limit 60
        ) t
        join public.profiles o on o.user_id = case when t.from_user = uid then t.to_user else t.from_user end
    ), '[]'),
    'pending_sent', (select count(*) from public.trades where from_user = uid and status = 'pending'),
    'max_pending', public._trade_setting('max_pending'),
    'today', public._trades_today(uid),
    'daily', public._trade_setting('daily')
  );
end;
$$;

/** Cartes d'un ami (pour composer un échange), hors éditions : [{ id, count, serials }] (serials : cartes numérotées) */
create or replace function public.friend_cards(p_username text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public._require_player();
  other uuid := public._player_id(p_username);
begin
  if public._friend_status(uid, other) <> 'friends' then
    raise exception 'Échanges réservés aux amis' using errcode = 'P0001', hint = 'TRADE_FRIENDS_ONLY';
  end if;
  return (
    select coalesce(json_agg(json_build_object(
             'id', uc.card_id,
             'count', uc.count,
             'serials', case when c.print_run is not null then (
               select json_agg(s.serial order by s.serial) from public.card_serials s
                where s.user_id = other and s.card_id = uc.card_id
             ) end
           )), '[]')
      from public.user_cards uc
      join public.cards c on c.id = uc.card_id
     where uc.user_id = other and c.edition_of is null
  );
end;
$$;

revoke execute on function public._trade_serials(uuid, text[]) from public, anon, authenticated;
