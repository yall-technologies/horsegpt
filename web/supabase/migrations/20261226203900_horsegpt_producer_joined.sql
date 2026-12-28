-- The Producer Office together with Events and Entries: where the two touch the same things. Each function is as it stood, with only these lines changed.
-- 1) The money sheet and the day's list count refunds that went back on a card, and credit: given here it is the rider's own money, used here it was paid at another show.
-- 2) A copied show keeps its classes' horse rules, indoors or out, and the ground. A later go and a side pot keep the class's rules, and each entry its rider's age and
--    horse's number. Later goes, the short go and the average start closed to entries: the office fills them.
-- 3) One notice for one draw and one heads-up for one ride, whether event_alerts, the office's own, or both are on.
-- 4) A run saved by a paired timer takes the same steps as one saved by hand: its round, a class that has to be worked out again, and the heads-up.
-- 5) Another horse, or handing an entry over, goes along into the later rounds and pots made from it. A pot the old rider pays for has to be scratched first. A back
--    number someone else still wears stays with them.
-- 6) "Download my data" holds what the Producer Office keeps about a member (producer_my_data).
-- Additive; changes no saved row. Undo: web/supabase/undo/UNDO_20261226203900_horsegpt_producer_joined.sql
create or replace function horsegpt.event_settlement(p_event uuid)
returns table (line text, amount_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_fees bigint; v_extras bigint; v_added bigint; v_purses bigint; v_won bigint; v_in bigint; v_card bigint; v_paid bigint; v_refunds bigint; v_expenses bigint; v_fixes bigint; v_unclaimed bigint; v_credits bigint; v_open int;
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  select coalesce(sum(n.fee_cents), 0) into v_fees from horsegpt.entries n where n.event_id = p_event and n.status not in ('scratched', 'cancelled');
  select coalesce((select sum(x.qty * x.price_cents) from horsegpt.entry_extras x where x.event_id = p_event), 0)
       + coalesce((select sum(b.qty * x.price_cents * case when x.per_night then greatest(1, b.depart_on - b.arrive_on) else 1 end) from horsegpt.stall_bookings b join horsegpt.event_extras x on x.id = b.event_extra_id where b.event_id = p_event and b.status <> 'cancelled'), 0) into v_extras;
  select coalesce(sum(c.added_money_cents), 0), coalesce(sum(horsegpt.class_pays(c.id)), 0), count(*) filter (where c.status <> 'final' or c.needs_rework) into v_added, v_purses, v_open from horsegpt.classes c where c.event_id = p_event;
  select coalesce(sum(rp.amount_cents), 0) into v_won from horsegpt.result_payouts rp join horsegpt.results r on r.id = rp.result_id where r.event_id = p_event and r.status in ('official', 'corrected');
  select coalesce(sum(l.amount_cents) filter (where l.kind in ('cash_in', 'check_in', 'card_external')), 0), coalesce(sum(- l.amount_cents) filter (where l.kind = 'payout'), 0), coalesce(sum(- l.amount_cents) filter (where l.kind = 'refund'), 0),
         coalesce(sum(- l.amount_cents) filter (where l.kind = 'expense'), 0), coalesce(sum(l.amount_cents) filter (where l.kind in ('correction', 'other')), 0) into v_in, v_paid, v_refunds, v_expenses, v_fixes from horsegpt.office_ledger l where l.event_id = p_event;
  select coalesce(sum(p.amount_cents), 0) into v_card from horsegpt.event_payments p where p.event_id = p_event and p.status = 'paid';
  -- what went back on a card for a scratched entry; once the card company reports a full refund, that payment and this both leave the count
  select v_refunds + coalesce(sum(r.card_back_cents), 0) into v_refunds from horsegpt.entry_requests r where r.event_id = p_event and r.status = 'yes';
  -- credit given here is the rider's own money, still in hand; credit used here was paid in at another show
  select coalesce(sum(x.amount_cents), 0) into v_credits from horsegpt.event_credits x where x.event_id = p_event;
  select coalesce(sum(k.amount_cents), 0) into v_unclaimed from horsegpt.payout_checks k where k.event_id = p_event and k.status = 'paid' and k.paid_at < now() - make_interval(days => horsegpt.setting_int('producer_unclaimed_days'));
  return query select * from (values
    ('fees', v_fees), ('extras', v_extras), ('added', v_added), ('purses', v_purses), ('won', v_won), ('purse_gap', v_purses - v_won), ('open_classes', v_open::bigint),
    ('taken', v_in), ('card', v_card), ('refunds', v_refunds), ('credits', v_credits), ('expenses', v_expenses), ('corrections', v_fixes), ('paid', v_paid),
    ('left_to_collect', v_fees + v_extras - (v_in + v_card - v_refunds - v_credits)), ('left_to_pay', v_won - coalesce((select sum(k.amount_cents) from horsegpt.payout_checks k where k.event_id = p_event and k.status <> 'void'), 0)::bigint), ('unclaimed', v_unclaimed),
    ('in_hand', v_in + v_card - v_paid - v_refunds - v_expenses + v_fixes), ('office_keeps', v_fees + v_extras - (v_purses - v_added) - v_expenses)) t(line, amount_cents);
end $$;

create or replace function horsegpt.producer_today()
returns table (event_id uuid, event_name text, slug text, starts_on date, status text, entries integer, new_entries integer, scratched integer, waiting integer, not_checked_in integer, taken_cents bigint, due_cents bigint, closes_at timestamptz, classes_to_draw integer, classes_to_close integer, sponsor_asks integer, spots_open integer, unpaid_people integer)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.slug, e.starts_on, e.status, n.live, n.fresh, n.scr, n.wait, n.nochk,
         (coalesce((select sum(l.amount_cents) from horsegpt.office_ledger l where l.event_id = e.id and l.kind in ('cash_in', 'check_in', 'card_external')), 0) + coalesce((select sum(p.amount_cents) from horsegpt.event_payments p where p.event_id = e.id and p.status = 'paid'), 0)
           + coalesce((select sum(l.amount_cents) from horsegpt.office_ledger l where l.event_id = e.id and l.kind = 'refund'), 0) - coalesce((select sum(r.card_back_cents) from horsegpt.entry_requests r where r.event_id = e.id and r.status = 'yes'), 0)
           - coalesce((select sum(k.amount_cents) from horsegpt.event_credits k where k.event_id = e.id), 0))::bigint, -- less what went back, and with credit counted at the show that uses it
         coalesce(n.fees, 0)::bigint, e.entries_close_at,
         (select count(*)::int from horsegpt.classes c where c.event_id = e.id and c.status in ('open', 'closed') and exists (select 1 from horsegpt.entries x where x.class_id = c.id and x.status not in ('scratched', 'cancelled'))),
         (select count(*)::int from horsegpt.classes c where c.event_id = e.id and c.status in ('running', 'results_in')),
         (select count(*)::int from horsegpt.sponsor_asks a join horsegpt.sponsor_slots s on s.id = a.slot_id where s.event_id = e.id and a.status = 'open'),
         (select count(*)::int from horsegpt.sponsor_slots s where s.event_id = e.id and s.status = 'open'),
         case when coalesce(e.ends_on, e.starts_on) <= current_date then (select count(*)::int from horsegpt.payouts_due(e.id) d where d.due_cents > 0) else 0 end
    from horsegpt.events e
    cross join lateral (select count(*) filter (where x.status not in ('scratched', 'cancelled'))::int live, count(*) filter (where x.created_at > now() - interval '1 day' and x.status not in ('scratched', 'cancelled'))::int fresh, count(*) filter (where x.status = 'scratched')::int scr,
        count(*) filter (where x.status = 'pending')::int wait, count(*) filter (where x.status in ('pending', 'entered', 'paid'))::int nochk, sum(x.fee_cents) filter (where x.status not in ('scratched', 'cancelled')) fees from horsegpt.entries x where x.event_id = e.id) n
   where horsegpt.is_member() and (e.owner_id = (select auth.uid()) or exists (select 1 from horsegpt.event_staff s where s.event_id = e.id and s.user_id = (select auth.uid()) and s.role in ('secretary', 'scorer')))
     and e.status not in ('cancelled', 'final') and coalesce(e.ends_on, e.starts_on) >= current_date - 30
   order by e.starts_on limit 20;
$$;

create or replace function horsegpt.event_copy(p_event uuid, p_starts_on date, p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare e horsegpt.events%rowtype; v_id uuid; v_shift int; v_name text; v_slug text;
begin
  select * into e from horsegpt.events where id = p_event;
  if not found or not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if p_starts_on is null then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  v_shift := p_starts_on - e.starts_on;
  v_name := coalesce(nullif(btrim(p_name), ''), e.name);
  v_slug := btrim(left(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), 60), '-') || '-' || left(replace(gen_random_uuid()::text, '-', ''), 8);
  insert into horsegpt.events (owner_id, producer_profile_id, name, slug, kind, disciplines, starts_on, ends_on, venue, city, state, address, lat, lng, timezone, entries_open_at, entries_close_at, terms_cover_publishing, show_public, about, contact, payment_link, enter_how, entry_terms, added_money_cents, venue_id, cover, ground)
  values ((select auth.uid()), case when e.owner_id = (select auth.uid()) then e.producer_profile_id end, v_name, v_slug, e.kind, e.disciplines, p_starts_on, e.ends_on + v_shift, e.venue, e.city, e.state, e.address, e.lat, e.lng, e.timezone, e.entries_open_at + make_interval(days => v_shift), e.entries_close_at + make_interval(days => v_shift),
    e.terms_cover_publishing, e.show_public, e.about, e.contact, e.payment_link, e.enter_how, e.entry_terms, e.added_money_cents, e.venue_id, e.cover, e.ground) returning id into v_id;
  with src as (select c.*, gen_random_uuid() new_id from horsegpt.classes c where c.event_id = p_event and coalesce(c.rides_as, '') <> 'short_go'),
  put as (
    insert into horsegpt.classes (id, event_id, name, discipline, kind, division_count, d_split, entry_fee_cents, office_fee_cents, added_money_cents, payback_pct, places_paid, go_rounds, sort, starts_at, team_event, max_horses_per_rider, show_on_horsegpt, let_ai_use, allow_export, entry_limit, min_age, max_age, needs_membership, registered_only, registry, min_horse_age, max_horse_age, status,
        payout_rule_id, payout_by, gaps, added_split, unfilled, rides_on, rides_as, parent_share_pct, round_no, draw_gap, pace_seconds, drag_every, drag_minutes, score_rule, judges)
    select s.new_id, v_id, s.name, s.discipline, s.kind, s.division_count, s.d_split, s.entry_fee_cents, s.office_fee_cents, s.added_money_cents, s.payback_pct, s.places_paid, s.go_rounds, s.sort, s.starts_at + make_interval(days => v_shift), s.team_event, s.max_horses_per_rider, s.show_on_horsegpt, s.let_ai_use, s.allow_export, s.entry_limit, s.min_age, s.max_age, s.needs_membership, s.registered_only, s.registry, s.min_horse_age, s.max_horse_age, case when s.rides_as in ('next_go', 'average') then 'closed' else 'open' end,
        s.payout_rule_id, s.payout_by, s.gaps, s.added_split, s.unfilled, (select p.new_id from src p where p.id = s.rides_on), s.rides_as, s.parent_share_pct, s.round_no, s.draw_gap, s.pace_seconds, s.drag_every, s.drag_minutes, s.score_rule, s.judges from src s returning id),
  pay as (insert into horsegpt.class_payees (class_id, payee_role, pct) select s.new_id, k.payee_role, k.pct from src s join horsegpt.class_payees k on k.class_id = s.id returning 1),
  days as (insert into horsegpt.event_schedule (event_id, class_id, starts_at, label, arena, sort) select v_id, s.new_id, d.starts_at + make_interval(days => v_shift), d.label, d.arena, d.sort from horsegpt.event_schedule d left join src s on s.id = d.class_id where d.event_id = p_event returning 1)
  select count(*) into v_shift from put;
  insert into horsegpt.event_extras (event_id, kind, label, price_cents, per_night, qty_available, sort) select v_id, x.kind, x.label, x.price_cents, x.per_night, x.qty_available, x.sort from horsegpt.event_extras x where x.event_id = p_event;
  insert into horsegpt.event_sponsors (event_id, name, website, logo_path, level, thanks_text, sort) select v_id, x.name, x.website, x.logo_path, x.level, x.thanks_text, x.sort from horsegpt.event_sponsors x where x.event_id = p_event;
  insert into horsegpt.event_staff (event_id, user_id, role, added_by) select v_id, x.user_id, x.role, (select auth.uid()) from horsegpt.event_staff x where x.event_id = p_event and x.user_id <> (select auth.uid()) on conflict do nothing;
  return v_id;
end $$;

create or replace function horsegpt.class_add_round(p_class uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_as text := p ->> 'as'; v_id uuid := nullif(p ->> 'use_class', '')::uuid; v_share numeric := coalesce((p ->> 'share_pct')::numeric, 0); v_top int := (p ->> 'top')::int; v_round int; v_used numeric;
begin
  select * into c from horsegpt.classes where id = p_class for update;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if c.rides_on is not null then raise exception 'HG_ROUND_OF_ROUND: add rounds to the first class' using errcode = '22023'; end if;
  select coalesce(sum(k.parent_share_pct), 0), 1 + count(*) filter (where k.rides_as in ('next_go', 'short_go')) into v_used, v_round from horsegpt.classes k where k.rides_on = p_class;
  if v_used + v_share > 100 then raise exception 'HG_OVER_100: % percent of the purse is already given to other rounds', v_used using errcode = '22023'; end if;
  if v_as = 'short_go' and not exists (select 1 from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.no_time_code is null) then
    raise exception 'HG_NO_RUNS: run the first go before the short go' using errcode = '22023';
  end if;
  if v_id is not null then
    update horsegpt.classes k set rides_on = p_class, rides_as = 'carryover' where k.id = v_id and k.event_id = c.event_id and k.id <> p_class and k.rides_on is null and not exists (select 1 from horsegpt.classes z where z.rides_on = k.id);
    if not found then raise exception 'HG_BAD_CLASS: that class can not use these runs' using errcode = '22023'; end if;
    return v_id;
  end if;
  insert into horsegpt.classes (event_id, name, discipline, kind, division_count, d_split, entry_fee_cents, office_fee_cents, added_money_cents, payback_pct, places_paid, sort, team_event, show_on_horsegpt, let_ai_use, allow_export,
      payout_rule_id, payout_by, gaps, added_split, unfilled, rides_on, rides_as, parent_share_pct, round_no, starts_at, min_age, max_age, needs_membership, registered_only, registry, min_horse_age, max_horse_age, status)
  values (c.event_id, left(coalesce(nullif(btrim(p ->> 'name'), ''), c.name || case v_as when 'next_go' then ' - Go ' || (v_round + 1) when 'short_go' then ' - Short go' when 'average' then ' - Average' else ' - Side pot' end), 120),
      c.discipline, c.kind, coalesce((p ->> 'divisions')::int, c.division_count), c.d_split, case when v_as = 'sidepot' then coalesce((p ->> 'fee_cents')::bigint, 0) else 0 end, case when v_as = 'sidepot' then coalesce((p ->> 'office_cents')::bigint, 0) else 0 end,
      coalesce((p ->> 'added_cents')::bigint, 0), c.payback_pct, c.places_paid, c.sort, c.team_event, c.show_on_horsegpt, c.let_ai_use, c.allow_export,
      c.payout_rule_id, c.payout_by, c.gaps, c.added_split, c.unfilled, p_class, v_as, v_share, least(case when v_as in ('next_go', 'short_go') then v_round + 1 else 1 end, 10), nullif(p ->> 'starts_at', '')::timestamptz,
      c.min_age, c.max_age, c.needs_membership, c.registered_only, c.registry, c.min_horse_age, c.max_horse_age, case when v_as = 'sidepot' then 'open' else 'closed' end) -- the office fills a later round; only a pot takes entries
  returning id into v_id;
  if v_as in ('next_go', 'short_go') then
    insert into horsegpt.entries (event_id, class_id, entrant_id, rider_profile_id, rider_name, animal_id, registry_horse_id, horse_name, status, back_number, team_role, notes, from_entry_id, rider_age, horse_reg_number)
    select n.event_id, v_id, n.entrant_id, n.rider_profile_id, n.rider_name, n.animal_id, n.registry_horse_id, n.horse_name, n.status, n.back_number, n.team_role, n.notes, n.id, n.rider_age, n.horse_reg_number
      from horsegpt.entries n
      left join lateral (select rank() over (order by r.time_seconds nulls last, r.score desc nulls last) k, r.entry_id from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.no_time_code is null) f on f.entry_id = n.id
     where n.class_id = p_class and n.status not in ('scratched', 'cancelled') and (v_as = 'next_go' or f.k <= coalesce(v_top, horsegpt.setting_int('producer_short_go_top')));
  end if;
  if v_share > 0 then perform horsegpt.class_flag_rework(p_class); end if;
  return v_id;
end $$;

create or replace function horsegpt.class_ride_enter(p_class uuid, p_entries uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_n int;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or c.rides_on is null or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  insert into horsegpt.entries (event_id, class_id, entrant_id, rider_profile_id, rider_name, animal_id, registry_horse_id, horse_name, status, back_number, from_entry_id, rider_age, horse_reg_number)
  select n.event_id, p_class, n.entrant_id, n.rider_profile_id, n.rider_name, n.animal_id, n.registry_horse_id, n.horse_name, 'entered', n.back_number, n.id, n.rider_age, n.horse_reg_number
    from horsegpt.entries n where n.id = any (p_entries) and n.class_id = c.rides_on and n.status not in ('scratched', 'cancelled')
     and not exists (select 1 from horsegpt.entries x where x.class_id = p_class and x.status not in ('scratched', 'cancelled')
                       and horsegpt.entry_rider_key(x.rider_profile_id, x.rider_name, x.entrant_id) = horsegpt.entry_rider_key(n.rider_profile_id, n.rider_name, n.entrant_id)
                       and horsegpt.entry_horse_key(x.animal_id, x.registry_horse_id, x.horse_name) = horsegpt.entry_horse_key(n.animal_id, n.registry_horse_id, n.horse_name));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.draw_tell(p_class uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare c record; r record; v_n int := 0;
begin
  select k.*, e.name event_name, e.slug into c from horsegpt.classes k join horsegpt.events e on e.id = k.event_id where k.id = p_class;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if not horsegpt.flag_on('producer_draw_notices') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  perform 1 from horsegpt.classes k where k.id = p_class for update;
  if exists (select 1 from horsegpt.event_updates u where u.class_id = p_class and u.kind = 'message' and u.message like 'The draw is up for %' and u.created_at >= (select max(d.made_at) from horsegpt.class_draws d where d.class_id = p_class)) then
    raise exception 'HG_TOLD: the riders already know about this draw' using errcode = '22023';
  end if;
  for r in
    select u.user_id, string_agg('#' || n.draw_position || coalesce(' ' || n.horse_name, ''), ', ' order by n.draw_position) spots
      from horsegpt.entries n cross join lateral (select n.entrant_id user_id union select p.owner_id from horsegpt.profiles p where p.id = n.rider_profile_id) u
     where n.class_id = p_class and n.draw_position is not null and n.status not in ('scratched', 'cancelled') and u.user_id is not null and not (u.user_id = n.entrant_id and horsegpt.can_run_event_as(c.event_id, u.user_id)) group by u.user_id
  loop
    -- the notice that goes out by itself (class_draw_posted) already reached them for this same draw
    continue when exists (select 1 from horsegpt.event_notices t join horsegpt.notifications z on z.user_id = t.user_id and z.kind = 'event_draw' and z.ref_id = c.event_id and z.created_at = t.created_at
                           where t.user_id = r.user_id and t.about = 'draw:' || p_class and t.created_at >= (select max(d.made_at) from horsegpt.class_draws d where d.class_id = p_class));
    if horsegpt.notify(r.user_id, 'events', 'draw_posted', 'The draw is up: ' || c.name, r.spots || ' · ' || c.event_name, '/events/' || c.slug, null, 'class', p_class) is not null then v_n := v_n + 1; end if;
  end loop;
  insert into horsegpt.event_updates (event_id, class_id, kind, message, created_by) values (c.event_id, p_class, 'message', left('The draw is up for ' || c.name || '.', 300), (select auth.uid()));
  return v_n;
end $$;

-- A heads-up to the rider who is close, after a run is saved by hand or by a paired timer. Once for each ride.
create or replace function horsegpt.on_deck_tell(p_entry uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare en record; v_next record;
begin
  select n.class_id, n.event_id, k.name class_name, e.slug into en from horsegpt.entries n join horsegpt.classes k on k.id = n.class_id join horsegpt.events e on e.id = n.event_id where n.id = p_entry;
  if horsegpt.flag_on('producer_on_deck_notices') then
    for v_next in select w.* from (
        select n.id, n.entrant_id, n.rider_profile_id, n.horse_name, row_number() over (order by n.draw_position) k from horsegpt.entries n
         where n.class_id = en.class_id and n.draw_position is not null and n.status not in ('scratched', 'cancelled')
           and not exists (select 1 from horsegpt.results x where x.entry_id = n.id and x.class_id = en.class_id and x.status in ('unofficial', 'official', 'corrected'))) w
       where w.k = horsegpt.setting_int('producer_on_deck') and not exists (select 1 from horsegpt.notifications z where z.kind = 'on_deck' and z.ref_id = w.id) loop
      perform horsegpt.notify(u.uid, 'events', 'on_deck', 'Get ready: you are number ' || v_next.k || ' in line', coalesce(v_next.horse_name || ' · ', '') || en.class_name, '/events/' || en.slug, null, 'entry', v_next.id)
         from (select v_next.entrant_id uid union select p.owner_id from horsegpt.profiles p where p.id = v_next.rider_profile_id) u where u.uid is not null and not horsegpt.can_run_event_as(en.event_id, u.uid)
           and not exists (select 1 from horsegpt.event_notices t join horsegpt.notifications y on y.user_id = t.user_id and y.kind = 'event_up_next' and y.ref_id = en.event_id and y.created_at = t.created_at
                            where t.user_id = u.uid and t.about = 'up_next:' || v_next.id); -- the event notice that counts them down already did
    end loop;
  end if;
end $$;

create or replace function horsegpt.office_save_run(p_entry uuid, p_time_seconds numeric, p_time_text text default null, p_no_time_code text default null, p_score numeric default null, p_points numeric default null, p_client_uuid uuid default null, p_device text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare en horsegpt.entries%rowtype; ev horsegpt.events%rowtype; c horsegpt.classes%rowtype; v_id uuid; v_scorer boolean; v_prev horsegpt.results%rowtype;
begin
  select * into en from horsegpt.entries where id = p_entry;
  if not found then raise exception 'HG_ENTRY_GONE: this entry was removed; refresh the draw' using errcode = 'P0002'; end if;
  if not horsegpt.can_run_event(en.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if p_client_uuid is not null then
    select r.id into v_id from horsegpt.results r where r.client_uuid = p_client_uuid;
    if v_id is not null then return v_id; end if;
  end if;
  if en.status in ('scratched', 'cancelled') then raise exception 'HG_SCRATCHED: that entry is out. Put it back in first' using errcode = '22023'; end if;
  select * into c from horsegpt.classes where id = en.class_id;
  if c.rides_as in ('average', 'sidepot', 'carryover') then raise exception 'HG_RIDES: this class takes its runs from another one. Score that one' using errcode = '22023'; end if;
  select * into ev from horsegpt.events where id = en.event_id;
  v_scorer := horsegpt.is_event_scorer(en.event_id);
  select * into v_prev from horsegpt.results r where r.entry_id = p_entry and r.class_id = en.class_id and r.status in ('unofficial', 'official', 'corrected')
   order by r.created_at desc limit 1 for update;
  if v_prev.id is not null then
    if v_prev.recorded_by_scorer and not v_scorer then
      raise exception 'HG_SCORER_WINS: the official scorer already saved this run' using errcode = '40001';
    end if;
    update horsegpt.results
       set time_seconds = p_time_seconds, time_text = coalesce(p_time_text, p_time_seconds::text), no_time_code = p_no_time_code,
           score = p_score, points = p_points, recorded_by = (select auth.uid()), recorded_device = left(p_device, 80),
           recorded_by_scorer = v_scorer, status = 'unofficial'
     where id = v_prev.id;
    perform horsegpt.class_flag_rework(en.class_id);
    return v_prev.id;
  end if;
  insert into horsegpt.results (event_id, class_id, entry_id, data_source_id, back_number, run_order, horse_name, animal_id,
    registry_horse_id, rider_name, rider_profile_id, time_seconds, time_text, no_time_code, score, points, status, recorded_by,
    recorded_device, recorded_by_scorer, client_uuid, go_round)
  values (en.event_id, en.class_id, en.id, ev.data_source_id, en.back_number, en.draw_position,
    coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)), en.animal_id, en.registry_horse_id,
    coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)), en.rider_profile_id,
    p_time_seconds, coalesce(p_time_text, p_time_seconds::text), p_no_time_code, p_score, p_points, 'unofficial',
    (select auth.uid()), left(p_device, 80), v_scorer, p_client_uuid, c.round_no)
  returning id into v_id;
  perform horsegpt.class_flag_rework(en.class_id);
  update horsegpt.classes set status = 'running' where id = en.class_id and status in ('open', 'closed', 'drawn');
  update horsegpt.events set status = 'live' where id = en.event_id and status = 'published';
  perform horsegpt.on_deck_tell(p_entry);
  return v_id;
end $$;

create or replace function horsegpt.timer_save_run(p_entry uuid, p_by uuid, p_seconds numeric, p_read uuid, p_device text)
returns void language plpgsql security definer set search_path = '' as $$
declare en horsegpt.entries%rowtype; c horsegpt.classes%rowtype;
begin
  select * into en from horsegpt.entries where id = p_entry;
  if not exists (select 1 from horsegpt.accounts a where a.user_id = p_by and a.status = 'active') or not (
       exists (select 1 from horsegpt.events e where e.id = en.event_id and e.owner_id = p_by)
    or exists (select 1 from horsegpt.event_staff s where s.event_id = en.event_id and s.user_id = p_by and s.role in ('secretary', 'scorer'))
    or exists (select 1 from horsegpt.admins ad where ad.user_id = p_by)) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if en.status in ('scratched', 'cancelled') then raise exception 'HG_SCRATCHED: that entry is out. Put it back in first' using errcode = '22023'; end if;
  select * into c from horsegpt.classes where id = en.class_id;
  if c.rides_as in ('average', 'sidepot', 'carryover') then raise exception 'HG_RIDES: this class takes its runs from another one. Score that one' using errcode = '22023'; end if;
  insert into horsegpt.results (event_id, class_id, entry_id, data_source_id, back_number, run_order, horse_name, animal_id, registry_horse_id, rider_name, rider_profile_id,
    time_seconds, time_text, status, recorded_by, recorded_device, recorded_by_scorer, client_uuid, go_round)
  select en.event_id, en.class_id, en.id, e.data_source_id, en.back_number, en.draw_position, coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)), en.animal_id, en.registry_horse_id,
    coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)), en.rider_profile_id, p_seconds, p_seconds::text, 'unofficial', p_by, left(p_device, 80),
    exists (select 1 from horsegpt.event_staff s where s.event_id = en.event_id and s.user_id = p_by and s.role = 'scorer'), p_read, c.round_no
    from horsegpt.events e where e.id = en.event_id;
  perform horsegpt.class_flag_rework(en.class_id);
  update horsegpt.classes set status = 'running' where id = en.class_id and status in ('open', 'closed', 'drawn');
  update horsegpt.events set status = 'live' where id = en.event_id and status = 'published';
  perform horsegpt.on_deck_tell(p_entry);
end $$;

create or replace function horsegpt.entry_request_do(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r horsegpt.entry_requests%rowtype; n horsegpt.entries%rowtype; v_office uuid; v_name text; v_back bigint; v_to uuid; v_rider text; v_most integer; v_with uuid[]; v_number text;
begin
  select * into r from horsegpt.entry_requests where id = p_id for update;
  select * into n from horsegpt.entries where id = r.entry_id for update;
  select e.owner_id into v_office from horsegpt.events e where e.id = r.event_id;
  v_name := coalesce(r.to_horse, (select a.name from horsegpt.animals a where a.id = r.to_animal));
  if r.kind in ('credit', 'refund') then
    if n.status not in ('scratched', 'cancelled') then raise exception 'HG_BACK_IN: the entry is in again' using errcode = '22023'; end if;
  else
    -- the same two rules as a new entry: one horse and rider once in a class, and the most horses for one rider
    v_to := case when r.kind = 'pass' then r.to_user else n.entrant_id end;
    v_rider := lower(btrim(case when r.kind = 'pass' then coalesce(r.to_rider, horsegpt.display_name(r.to_user)) else coalesce(n.rider_name, '') end));
    if exists (select 1 from horsegpt.entries x where x.class_id = n.class_id and x.id <> n.id and x.entrant_id = v_to and x.status not in ('scratched', 'cancelled')
               and (x.animal_id = r.to_animal or (r.to_animal is null and lower(x.horse_name) = lower(v_name))) and lower(btrim(coalesce(x.rider_name, ''))) = v_rider) then
      raise exception 'HG_ALREADY_IN: % is already in that class', coalesce(v_name, 'that horse') using errcode = '22023';
    end if;
    select c.max_horses_per_rider into v_most from horsegpt.classes c where c.id = n.class_id;
    if r.kind = 'pass' and (select count(*) from horsegpt.entries x where x.class_id = n.class_id and x.id <> n.id and x.status not in ('scratched', 'cancelled')
         and coalesce(x.rider_profile_id::text, nullif(lower(btrim(x.rider_name)), ''), x.entrant_id::text) = coalesce(nullif(v_rider, ''), v_to::text)) >= v_most then
      raise exception 'HG_MAX_HORSES: % horses per rider in this class', v_most using errcode = '22023';
    end if;
  end if;
  if r.kind in ('horse', 'pass') then
    -- the later rounds and side pots made from this entry go with it, unless they already ran
    select coalesce(array_agg(x.id), '{}') into v_with from horsegpt.entries x where x.from_entry_id = n.id and x.entrant_id is not distinct from n.entrant_id and x.status not in ('scratched', 'cancelled') and not exists (select 1 from horsegpt.results z where z.entry_id = x.id);
    -- a pot takes the runs of this entry: the old rider would pay for the new rider's run
    if r.kind = 'pass' and exists (select 1 from horsegpt.entries x where x.id = any (v_with) and x.fee_cents > 0) then raise exception 'HG_IN_POT: scratch the side pot entry first' using errcode = '22023'; end if;
    -- a back number someone else still wears stays with them; the office gives this entry a new one
    v_number := case when not exists (select 1 from horsegpt.entries x where x.event_id = n.event_id and x.back_number = n.back_number and x.id <> n.id and not (x.id = any (v_with)) and x.status not in ('scratched', 'cancelled')
         and (r.kind = 'pass' or horsegpt.entry_rider_key(x.rider_profile_id, x.rider_name, x.entrant_id) <> horsegpt.entry_rider_key(n.rider_profile_id, n.rider_name, n.entrant_id))) then n.back_number end;
    v_with := v_with || n.id;
  end if;
  perform set_config('horsegpt.event_intake', 'on', true);
  if r.kind = 'horse' then
    update horsegpt.entries set animal_id = r.to_animal, registry_horse_id = null, horse_name = left(v_name, 120), horse_reg_number = r.to_reg_number, back_number = v_number where id = any (v_with);
  elsif r.kind = 'pass' then
    if n.paid_how = 'card' then update horsegpt.entry_requests set card_cents = n.fee_cents where id = r.id; end if;
    update horsegpt.entries set entrant_id = r.to_user, rider_profile_id = null, animal_id = r.to_animal, registry_horse_id = null, horse_name = left(v_name, 120), horse_reg_number = r.to_reg_number,
           rider_name = coalesce(r.to_rider, horsegpt.display_name(r.to_user)), rider_age = r.to_rider_age, terms_agreed_at = r.to_agreed_at, notes = null, division_pick = null, paid_how = case when paid_how is not null then 'office' end, back_number = v_number, buddy_group = null where id = any (v_with);
    perform horsegpt.event_office_charge(r.event_id, r.to_user);
    -- the office charge goes with entries: it leaves with the last one, while entries are still open
    if not exists (select 1 from horsegpt.entries x where x.event_id = r.event_id and x.entrant_id = r.from_user and x.status not in ('scratched', 'cancelled'))
       and exists (select 1 from horsegpt.events e where e.id = r.event_id and e.status = 'published' and (e.entries_close_at is null or e.entries_close_at > now())) then
      delete from horsegpt.entry_extras y using horsegpt.event_extras x where x.id = y.event_extra_id and x.kind = 'office_fee' and y.event_id = r.event_id and y.entrant_id = r.from_user;
    end if;
  else
    v_back := case when r.kind = 'refund' then horsegpt.entry_card_back(n.id) else 0 end;
    if n.paid_how = 'card' then update horsegpt.entry_requests set card_cents = n.fee_cents, card_back_cents = v_back where id = r.id; end if;
    if r.kind = 'credit' then
      insert into horsegpt.event_credits (user_id, office_id, event_id, request_id, amount_cents) values (r.from_user, v_office, r.event_id, r.id, n.fee_cents);
    elsif n.fee_cents > v_back then
      insert into horsegpt.office_ledger (event_id, kind, amount_cents, entry_id, payer_name, note, device_id)
      values (r.event_id, 'refund', v_back - n.fee_cents, n.id, left(horsegpt.display_name(r.from_user), 120), 'Refund for a scratched entry', 'web');
    end if;
  end if;
  perform set_config('horsegpt.event_intake', 'off', true);
end $$;

-- What the Producer Office keeps about the signed-in member. Who wrote a payment down stays out. Left out: the lists of payout rules and class templates, a show's draws,
-- shares, sponsor spots and offers, which are the show's own records.
create or replace function horsegpt.producer_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); who constant text[] := array['user_id', 'owner_id', 'created_by', 'sent_by', 'recorded_by', 'payee_profile_id'];
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'prize_money_handed_to_me', coalesce((select jsonb_agg(to_jsonb(x) - who - 'payee_key' - 'client_uuid' || jsonb_build_object('event', (select e.name from horsegpt.events e where e.id = x.event_id))) from horsegpt.payout_checks x where x.payee_profile_id is not null and horsegpt.owns_profile(x.payee_profile_id)), '[]'),
    'points_series', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('shows', (select coalesce(jsonb_agg(jsonb_build_object('event', e.name, 'times', s.times)), '[]') from horsegpt.event_series_shows s join horsegpt.events e on e.id = s.event_id where s.series_id = x.id))) from horsegpt.event_series x where x.owner_id = v_me), '[]'),
    'sponsor_spots_asked_for', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.sponsor_asks x where x.user_id = v_me), '[]'),
    'sponsor_offers_claimed', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.sponsor_offer_claims x where x.user_id = v_me), '[]'),
    'sponsors_seen', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('sponsor', (select s.name from horsegpt.event_sponsors s where s.id = x.sponsor_id))) from horsegpt.sponsor_counts x where x.user_id = v_me), '[]'),
    'event_thank_you_notes', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_thanks x where x.user_id = v_me), '[]'),
    'awards_won', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_awards x where exists (select 1 from horsegpt.results r where r.id = x.result_id and r.rider_profile_id is not null and horsegpt.owns_profile(r.rider_profile_id))), '[]'),
    'awards_written', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_awards x where x.created_by = v_me), '[]'),
    'judges_scores_of_my_runs', coalesce((select jsonb_agg(jsonb_build_object('entry_id', x.entry_id, 'judge', x.judge_no, 'score', x.score) order by x.entry_id, x.judge_no) from horsegpt.run_scores x join horsegpt.entries n on n.id = x.entry_id where n.entrant_id = v_me), '[]'),
    'office_notices_sent', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_blasts x where x.sent_by = v_me), '[]'));
end $$;

CREATE OR REPLACE FUNCTION horsegpt.my_data_export()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) - 'invite_id' from horsegpt.accounts a where a.user_id = v_me),
    'login_email', (select u.email from auth.users u where u.id = v_me),
    'setup_answers', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.setup_answers s where s.user_id = v_me), '[]'),
    'add_later', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.add_later s where s.user_id = v_me), '[]'),
    'pages', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.profiles p where p.owner_id = v_me), '[]'),
    'horses', coalesce((select jsonb_agg(to_jsonb(an)) from horsegpt.animals an where an.owner_id = v_me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(f) - 'follower') from horsegpt.follows f where f.follower = v_me), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.posts p where p.author = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from horsegpt.post_comments c where c.author = v_me), '[]'),
    'saved_posts', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.post_saves s where s.user_id = v_me), '[]'),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'people', (select jsonb_agg(horsegpt.display_name(lp.user_id)) from horsegpt.social_list_people lp where lp.list_id = l.id))) from horsegpt.social_lists l where l.owner_id = v_me), '[]'),
    'feed_choices', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id') from horsegpt.feed_choices c where c.user_id = v_me), '[]'),
    'poll_votes', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_votes v where v.user_id = v_me), '[]'),
    'posts_seen', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_views v where v.user_id = v_me), '[]'),
    'invites_sent', coalesce((select jsonb_agg(to_jsonb(i)) from horsegpt.my_invites() i), '[]'),
    'private_notes', coalesce((select jsonb_agg(to_jsonb(n) - 'link_id') from horsegpt_lockbox.private_notes n where n.link_id = v_link), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'created_at', c.created_at,
                 'messages', (select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at)
                              from horsegpt_lockbox.messages m where m.conversation_id = c.id)))
               from horsegpt_lockbox.conversations c where c.link_id = v_link), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link
                and not exists (select 1 from horsegpt_lockbox.msg_extras e where e.message_id = d.id and e.deleted_at is not null)), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(ch)) from horsegpt.my_children() ch), '[]'))
  -- What Cash, My Horses, Results and the feed keep. On a shared horse: what I wrote. On my own horse: everything on it, but not what an earlier owner wrote on its tag, cards and alerts or was sent about it.
  || jsonb_build_object(
    'money_requests', coalesce((select jsonb_agg(to_jsonb(q) - 'idempotency_key' || jsonb_build_object('asked_by', horsegpt.display_name(q.asker_id), 'asked', horsegpt.display_name(q.payer_id))) from horsegpt.cash_requests q where v_me in (q.asker_id, q.payer_id)), '[]'),
    'bills_split', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.cash_splits x where x.owner_id = v_me), '[]'),
    'money_sent_and_received', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', horsegpt.display_name(c.from_owner_id), 'to', horsegpt.display_name(c.to_owner_id), 'kind', c.kind, 'amount_cents', c.amount_cents, 'note', c.note, 'status', c.status, 'at', c.created_at)) from horsegpt.cash_transfers c where v_me in (c.from_owner_id, c.to_owner_id)), '[]'),
    'horse_milestones', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_milestones x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_life', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_life x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_tags', coalesce((select jsonb_agg(case when horsegpt.horse_held_by(x.animal_id, x.saved_by, 3) then to_jsonb(x) else to_jsonb(x) - array['note', 'contact_ids', 'vet_ids', 'picks_hidden', 'saved_by'] end) from horsegpt.horse_tags x where exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_tag_notes', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.horse_tag_notes x where x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_alerts', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_alerts x where (x.created_by = v_me or (horsegpt.horse_alert_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_heights', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_heights x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_id_photos', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_id_photos x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('horses', (select jsonb_agg(i.animal_id) from horsegpt.horse_list_items i where i.list_id = x.id))) from horsegpt.horse_lists x where x.user_id = v_me), '[]'),
    'horse_cards', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_cards x where (x.created_by = v_me or (horsegpt.horse_card_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_page_visits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_views x where (exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_people_contacts', coalesce((select jsonb_agg(to_jsonb(x) - 'saved_by') from horsegpt_lockbox.horse_person_contacts x where x.saved_by = v_me), '[]'),
    'horse_dna_tests', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_dna_tests x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_record_answers', coalesce((select jsonb_agg(to_jsonb(x) - 'answered_by') from horsegpt.horse_record_answers x where x.answered_by = v_me), '[]'),
    'horse_result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'tied_by') from horsegpt.horse_result_videos x where x.tied_by = v_me), '[]'),
    'horse_video_links', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_video_links x where (x.added_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_quiet_reminders', coalesce((select jsonb_agg(to_jsonb(x) - 'stopped_by') from horsegpt.horse_quiet_events x where x.stopped_by = v_me), '[]'),
    'horse_merges', coalesce((select jsonb_agg(to_jsonb(x) - 'merged_by') from horsegpt.horse_merges x where x.merged_by = v_me), '[]'),
    'result_marks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_marks x where x.user_id = v_me), '[]'),
    'result_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_votes x where x.user_id = v_me), '[]'),
    'result_favorites', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_favorites x where x.user_id = v_me), '[]'),
    'result_follows', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'seen_keys' - 'told_keys') from horsegpt.result_follows x where x.user_id = v_me), '[]'),
    'result_guesses', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_guesses x where x.user_id = v_me), '[]'),
    'result_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.result_challenges x where x.owner_id = v_me), '[]'),
    'result_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_challenge_entries x where x.user_id = v_me), '[]'),
    'result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_videos x where x.user_id = v_me), '[]'),
    'contact_shared_with', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.follow_contacts x where x.user_id = v_me), '[]'),
    'feed_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_prefs x where x.user_id = v_me), '[]'),
    'comment_likes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.comment_likes x where x.user_id = v_me), '[]'),
    'post_edits', coalesce((select jsonb_agg(to_jsonb(e)) from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where p.author = v_me), '[]'),
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'))
  -- What Messages keeps: what I wrote, picked, saved and set, and what my pages answer by themselves. Other people's words are not mine to download.
  || jsonb_build_object(
    'group_messages_sent', coalesce((select jsonb_agg(jsonb_build_object('group', d.group_id, 'body', d.body, 'at', d.created_at)) from horsegpt_lockbox.group_messages d where d.sender_link = v_link and not exists (select 1 from horsegpt_lockbox.msg_extras e where e.message_id = d.id and e.deleted_at is not null)), '[]'),
    'barn_messages_sent', coalesce((select jsonb_agg(jsonb_build_object('barn', b.barn_id, 'body', b.body, 'at', b.created_at)) from horsegpt.barn_messages b where b.sender_id = v_me), '[]'),
    'message_files_and_replies', coalesce((select jsonb_agg(to_jsonb(e) - array['sender_link', 'client_id', 'pinned_by', 'deleted_at']) from horsegpt_lockbox.msg_extras e where e.sender_link = v_link and e.deleted_at is null and (exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = e.message_id) or exists (select 1 from horsegpt_lockbox.group_messages d where d.id = e.message_id) or exists (select 1 from horsegpt.barn_messages d where d.id = e.message_id))), '[]'),
    'message_earlier_words', coalesce((select jsonb_agg(to_jsonb(w)) from horsegpt_lockbox.msg_edits w join horsegpt_lockbox.msg_extras e on e.message_id = w.message_id where e.sender_link = v_link and e.deleted_at is null and (exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = e.message_id) or exists (select 1 from horsegpt_lockbox.group_messages d where d.id = e.message_id) or exists (select 1 from horsegpt.barn_messages d where d.id = e.message_id))), '[]'),
    'message_reactions', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_reactions x where x.link_id = v_link), '[]'),
    'message_poll_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_votes x where x.link_id = v_link), '[]'),
    'messages_saved', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_saved x where x.link_id = v_link), '[]'),
    'messages_for_later', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_later x where x.link_id = v_link), '[]'),
    'chat_choices', coalesce((select jsonb_agg(to_jsonb(x) - array['link_id', 'typing_at']) from horsegpt_lockbox.msg_state x where x.link_id = v_link), '[]'),
    'message_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_prefs x where x.link_id = v_link), '[]'),
    'message_rules_for_a_child', coalesce((select jsonb_agg(jsonb_build_object('child', horsegpt.display_name(horsegpt.user_of_link(x.minor_link)), 'private_off', x.private_off, 'groups_off', x.groups_off, 'set_at', x.set_at)) from horsegpt_lockbox.minor_message_rules x where v_link in (x.minor_link, x.set_by)), '[]'),
    'page_automatic_replies', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.page_reply_setup x where exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'),
    'page_saved_replies', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.page_replies x where exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'),
    'page_updates_sent', coalesce((select jsonb_agg(to_jsonb(x) - 'author_link') from horsegpt_lockbox.page_message_updates x where x.author_link = v_link or exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'))
  -- What Horse Health keeps: how a record I wrote or own changed, my links and who opened them, asks and fever watches. A record its owner keeps to themselves stays out.
  || jsonb_build_object(
    'health_record_changes', coalesce((select jsonb_agg(to_jsonb(x) - 'changed_by') from horsegpt.care_record_history x where x.written_by = v_me or (not coalesce((x.before ->> 'only_me')::boolean, false) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'health_links', coalesce((select jsonb_agg(to_jsonb(x) - 'maker_id' - 'path' || jsonb_build_object(
        'opened', (select jsonb_agg(jsonb_build_object('what', v.what, 'at', v.seen_at)) from horsegpt.health_share_views v where v.share_id = x.id),
        'notes', (select jsonb_agg(to_jsonb(n) - 'share_id') from horsegpt.health_share_notes n where n.share_id = x.id))) from horsegpt.health_shares x where x.maker_id = v_me), '[]'),
    'health_asks', coalesce((select jsonb_agg(to_jsonb(x) - 'asker_id' - 'decided_by' || jsonb_build_object('asked_by', horsegpt.display_name(x.asker_id))) from horsegpt.health_asks x where x.asker_id = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'health_watches', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.health_watches x where x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'))
  -- What Events and Entries keeps: what the member asked, sent, entered, paid, follows and set, and a timer's readings of their own runs.
  || horsegpt.events_my_data()
  -- What the Producer Office keeps: prize money they were handed, their series, sponsor asks, claims, notes, awards, scores and the notices they sent.
  || horsegpt.producer_my_data();
end $function$;

revoke all on function horsegpt.on_deck_tell(uuid), horsegpt.producer_my_data() from public, anon, authenticated;
