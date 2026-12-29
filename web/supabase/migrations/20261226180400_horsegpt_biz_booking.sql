-- Booking with each pro's own rules: yes at once or after a look, a gap between bookings, notice, days off, a waiting list, packs of lessons, moving a booking, and who didn't come.
-- Undo: supabase/undo/UNDO_20261226180400_horsegpt_biz_booking.sql

create or replace function horsegpt.booking_rules_set(p_offer uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_page uuid := nullif(p->>'page', '')::uuid;
begin
  perform horsegpt.biz_need(horsegpt.owns_offer(p_offer), 'HG_NOT_YOURS');
  perform horsegpt.biz_need(v_page is null or horsegpt.runs_business(v_page), 'HG_NOT_YOURS');
  update horsegpt.booking_offers o set profile_id = v_page, yes_at_once = coalesce((p->>'yes_at_once')::boolean, false), gap_minutes = coalesce((p->>'gap_minutes')::int, 0), notice_hours = coalesce((p->>'notice_hours')::int, 0),
    ahead_days = coalesce((p->>'ahead_days')::int, 60), cancel_hours = coalesce((p->>'cancel_hours')::int, 24), again_weeks = (p->>'again_weeks')::int, needs_address = coalesce((p->>'needs_address')::boolean, false), updated_at = now() where o.id = p_offer;
end $$;

-- What a booking screen needs to know about one offer beyond its name and price.
create or replace function horsegpt.booking_rules(p_offer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('yes_at_once', o.yes_at_once, 'gap_minutes', o.gap_minutes, 'notice_hours', o.notice_hours, 'ahead_days', o.ahead_days, 'cancel_hours', o.cancel_hours, 'again_weeks', o.again_weeks, 'needs_address', o.needs_address, 'page', o.profile_id,
      'pass_left', (select sum(x.total - x.used)::int from horsegpt.biz_passes x where x.offer_id = o.id and x.holder_id = (select auth.uid()) and (x.good_until is null or x.good_until >= current_date)),
      'waiting', coalesce((select jsonb_agg(w.day order by w.day) from horsegpt.biz_waits w where w.offer_id = o.id and w.user_id = (select auth.uid()) and w.told_at is null and w.day >= current_date), '[]'))
   || case when o.owner_id = (select auth.uid()) then jsonb_build_object('passes', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'who', horsegpt.biz_name(x.holder_id), 'total', x.total, 'used', x.used, 'note', x.note, 'good_until', x.good_until) order by x.created_at desc) from horsegpt.biz_passes x where x.offer_id = o.id), '[]'),
      'clients', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by lower(c.name)) from horsegpt.biz_clients c where c.profile_id = o.profile_id and c.user_id is not null and c.gone_at is null), '[]')) else '{}' end
  from horsegpt.booking_offers o where o.id = p_offer and horsegpt.is_member() and (o.active or o.owner_id = (select auth.uid()));
$$;

-- Open times, minus the pro's days off, times too soon or too far out, and with the gap kept between bookings.
create or replace function horsegpt.booking_open_slots(p_offer uuid, p_from date default current_date, p_days integer default 14)
returns table (starts_at timestamptz, ends_at timestamptz, spots_left integer)
language sql stable security definer set search_path = '' as $$
  with o as (
    select * from horsegpt.booking_offers bo
    where bo.id = p_offer and horsegpt.is_member() and horsegpt.test_row_visible(bo.owner_id) and (bo.active or bo.owner_id = (select auth.uid())) and not horsegpt.blocked_either(bo.owner_id)
  ), d as (
    select (p_from + g)::date as day from generate_series(0, least(greatest(coalesce(p_days, 14), 1), 31) - 1) g
  ), w as (
    select o.id, o.minutes, o.gap_minutes, o.notice_hours, o.ahead_days, o.capacity, o.tz, d.day, (t->>'start')::time as st, (case when t->>'end' = '24:00' then '23:59:59' else t->>'end' end)::time as en
    from o cross join d cross join lateral jsonb_array_elements(o.open_times) t
    where (t->>'dow')::int = extract(dow from d.day)::int
      and not exists (select 1 from horsegpt.biz_days_off f where f.owner_id = o.owner_id and d.day between f.from_on and f.to_on)
  ), s as (
    select w.id, w.capacity, (w.day + w.st + make_interval(mins => (w.minutes + w.gap_minutes) * k)) as local_start, w.minutes, w.tz, w.notice_hours, w.ahead_days
    from w cross join lateral generate_series(0, greatest(floor((extract(epoch from (w.en - w.st)) / 60 + w.gap_minutes) / (w.minutes + w.gap_minutes))::int - 1, -1)) k
  ), n as (
    select (s.local_start at time zone s.tz) as starts_at, ((s.local_start + make_interval(mins => s.minutes)) at time zone s.tz) as ends_at, s.capacity, s.notice_hours, s.ahead_days,
      (select count(*)::int from horsegpt.offer_bookings b where b.offer_id = s.id and b.status in ('requested', 'confirmed') and b.starts_at = (s.local_start at time zone s.tz)) as taken from s
  )
  select n.starts_at, n.ends_at, n.capacity - n.taken from n
   where n.starts_at > now() + make_interval(hours => n.notice_hours) and n.starts_at < now() + make_interval(days => n.ahead_days) and n.capacity > n.taken order by 1;
$$;

-- A child's booking is told to every parent linked to them: what, when, with whom and where.
create or replace function horsegpt.biz_tell_parents(p_booking uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare b horsegpt.offer_bookings%rowtype; o horsegpt.booking_offers%rowtype;
begin
  select * into b from horsegpt.offer_bookings x where x.id = p_booking;
  if b.id is null or not horsegpt.is_minor_account(b.booker_id) then return; end if;
  select * into o from horsegpt.booking_offers x where x.id = b.offer_id;
  perform horsegpt.notify(g.user_id, 'safety', 'child_booking', left(horsegpt.display_name(b.booker_id), 80) || case when b.status = 'confirmed' then ' booked: ' else ' asked to book: ' end || o.title,
      concat_ws(' · ', to_char(b.starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM'), 'with ' || horsegpt.display_name(o.owner_id), 'at ' || b.address), '/book', b.booker_id, 'booking', b.id)
    from (select distinct lp.user_id from horsegpt_lockbox.links lm join horsegpt_lockbox.guardian_links gl on gl.minor_link = lm.link_id join horsegpt_lockbox.links lp on lp.link_id = gl.guardian_link
           where lm.user_id = b.booker_id and gl.approved_at is not null and gl.ended_at is null) g;
end $$;

-- What the children linked to me have booked, for the parent's own booking screen.
create or replace function horsegpt.child_bookings()
returns table (id uuid, child text, title text, pro text, starts_at timestamptz, tz text, status text, address text)
language sql stable security definer set search_path = '' as $$
  select b.id, horsegpt.display_name(b.booker_id), o.title, horsegpt.display_name(o.owner_id), b.starts_at, o.tz, b.status, b.address
    from horsegpt_lockbox.guardian_links g join horsegpt_lockbox.links l on l.link_id = g.minor_link join horsegpt.offer_bookings b on b.booker_id = l.user_id join horsegpt.booking_offers o on o.id = b.offer_id
   where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null and horsegpt.is_minor_account(b.booker_id) and b.starts_at > now() - interval '30 days' order by b.starts_at desc limit 100;
$$;

-- Books a time. A pro who says yes at once gets a confirmed booking; otherwise it waits for their yes. A pack somebody already paid for pays for it.
create or replace function horsegpt.biz_book(p_offer uuid, p_starts_at timestamptz, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.booking_offers%rowtype; v_id uuid; v_slot record; v_pass uuid; v_animal uuid := nullif(p->>'animal', '')::uuid; v_horse text := nullif(left(btrim(coalesce(p->>'horse', '')), 120), ''); v_when text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from horsegpt.booking_offers where id = p_offer and active;
  if o.id is null or horsegpt.blocked_either(o.owner_id) or not horsegpt.account_active(o.owner_id) then raise exception 'HG_NOT_FOUND: this booking is not open' using errcode = 'P0002'; end if;
  if o.owner_id = v_me then raise exception 'HG_OWN: you can''t book your own slot' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.offer_bookings where booker_id = v_me and created_at > now() - interval '1 day') >= horsegpt.setting_int('booking_requests_per_day', 20) then
    raise exception 'HG_LIMIT: % bookings a day', horsegpt.setting_int('booking_requests_per_day', 20) using errcode = '54000';
  end if;
  perform horsegpt.biz_need(not o.needs_address or char_length(btrim(coalesce(p->>'address', ''))) >= 3, 'HG_NEEDS_ADDRESS');
  if v_animal is not null then
    perform horsegpt.biz_need(horsegpt.can_edit_horse(v_animal), 'HG_NOT_FOUND');
    select left(coalesce(an.barn_name, an.name), 120) into v_horse from horsegpt.animals an where an.id = v_animal;
  end if;
  perform pg_advisory_xact_lock(hashtext(p_offer::text || p_starts_at::text));
  select * into v_slot from horsegpt.booking_open_slots(p_offer, (p_starts_at at time zone o.tz)::date, 1) s where s.starts_at = p_starts_at;
  if v_slot.starts_at is null then raise exception 'HG_TAKEN: that time is no longer open' using errcode = '23P01'; end if;
  if exists (select 1 from horsegpt.offer_bookings where offer_id = p_offer and booker_id = v_me and starts_at = p_starts_at and status in ('requested', 'confirmed')) then
    raise exception 'HG_DUP: you already asked for this time' using errcode = '23505';
  end if;
  update horsegpt.biz_passes x set used = x.used + 1 where x.id = (select y.id from horsegpt.biz_passes y where y.offer_id = p_offer and y.holder_id = v_me and y.used < y.total and (y.good_until is null or y.good_until >= current_date) order by y.good_until nulls last, y.created_at limit 1 for update) returning x.id into v_pass;
  insert into horsegpt.offer_bookings (offer_id, booker_id, starts_at, ends_at, horse_name, note, status, address, animal_id, pass_id)
  values (p_offer, v_me, p_starts_at, v_slot.ends_at, v_horse, nullif(left(btrim(coalesce(p->>'note', '')), 1000), ''), case when o.yes_at_once then 'confirmed' else 'requested' end, nullif(left(btrim(coalesce(p->>'address', '')), 300), ''), v_animal, v_pass)
  returning id into v_id;
  delete from horsegpt.biz_waits w where w.offer_id = p_offer and w.user_id = v_me and w.day = (p_starts_at at time zone o.tz)::date;
  if o.profile_id is not null then
    insert into horsegpt.biz_counts as c (profile_id, what) values (o.profile_id, 'book') on conflict (profile_id, day, what) do update set n = c.n + 1;
    if o.yes_at_once then perform horsegpt.biz_client_from(o.profile_id, v_me); end if;
  end if;
  v_when := to_char(p_starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM');
  perform horsegpt.notify(o.owner_id, 'reminders', case when o.yes_at_once then 'booking_made' else 'booking_request' end, case when o.yes_at_once then 'New booking: ' else 'New booking request: ' end || o.title, v_when || coalesce(' · ' || v_horse, ''), '/book/manage', v_me, 'booking', v_id);
  perform horsegpt.biz_tell_parents(v_id);
  return v_id;
end $$;

create or replace function horsegpt.booking_request(p_offer uuid, p_starts_at timestamptz, p_horse text default null, p_note text default null)
returns uuid language sql security definer set search_path = '' as $$ select horsegpt.biz_book(p_offer, p_starts_at, jsonb_build_object('horse', p_horse, 'note', p_note)); $$;

-- A time opened up: the next few people waiting for that day hear about it. First to book gets it.
create or replace function horsegpt.biz_tell_waiting(p_offer uuid, p_starts_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.booking_offers%rowtype; r record;
begin
  select * into o from horsegpt.booking_offers x where x.id = p_offer and x.active;
  if o.id is null or p_starts_at < now() then return; end if;
  for r in select w.id, w.user_id from horsegpt.biz_waits w where w.offer_id = p_offer and w.day = (p_starts_at at time zone o.tz)::date and w.told_at is null order by w.created_at limit horsegpt.setting_int('booking_wait_tell', 3) for update skip locked loop
    perform horsegpt.notify(r.user_id, 'reminders', 'booking_opened', 'A time opened up: ' || o.title, to_char(p_starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM'), '/book/' || o.id, null, 'booking_offer', o.id);
    update horsegpt.biz_waits set told_at = now() where id = r.id;
  end loop;
end $$;

create or replace function horsegpt.biz_wait(p_offer uuid, p_day date, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  perform horsegpt.biz_need(horsegpt.is_member() and exists (select 1 from horsegpt.booking_offers o where o.id = p_offer and o.active and o.owner_id <> v_me and not horsegpt.blocked_either(o.owner_id)), 'HG_NOT_FOUND');
  if not p_on then delete from horsegpt.biz_waits w where w.offer_id = p_offer and w.user_id = v_me and w.day = p_day; return; end if;
  perform horsegpt.biz_need(p_day between current_date and current_date + 366, 'HG_BAD_DAY');
  perform horsegpt.biz_need((select count(*) from horsegpt.biz_waits w where w.user_id = v_me and w.day >= current_date) < 100, 'HG_DAY_LIMIT');
  insert into horsegpt.biz_waits (offer_id, user_id, day) values (p_offer, v_me, p_day) on conflict (offer_id, user_id, day) do update set told_at = null;
end $$;

create or replace function horsegpt.booking_set_status(p_id uuid, p_status text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.offer_bookings%rowtype; o horsegpt.booking_offers%rowtype; v_when text; v_late boolean := false;
begin
  select * into b from horsegpt.offer_bookings where id = p_id for update;
  if b.id is null then raise exception 'HG_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into o from horsegpt.booking_offers where id = b.offer_id;
  v_when := to_char(b.starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM');
  if p_status in ('confirmed', 'declined') then
    if o.owner_id <> v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if b.status not in ('requested', 'confirmed') then raise exception 'HG_CLOSED: this booking was already closed' using errcode = '22023'; end if;
    update horsegpt.offer_bookings set status = p_status, owner_note = nullif(left(btrim(p_note), 500), ''), updated_at = now() where id = p_id;
    if p_status = 'confirmed' then perform horsegpt.biz_client_from(o.profile_id, b.booker_id); end if;
    perform horsegpt.notify(b.booker_id, 'reminders', 'booking_' || p_status, (case p_status when 'confirmed' then 'Booked: ' else 'Not available: ' end) || o.title, v_when || coalesce(' · ' || nullif(btrim(p_note), ''), ''), '/book', v_me, 'booking', p_id);
  elsif p_status = 'cancelled' then
    if b.booker_id <> v_me and o.owner_id <> v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if b.status in ('declined', 'cancelled') then return b.status; end if;
    v_late := v_me = b.booker_id and b.status = 'confirmed' and b.starts_at < now() + make_interval(hours => o.cancel_hours);
    update horsegpt.offer_bookings set status = 'cancelled', late_cancel = v_late, updated_at = now() where id = p_id;
    perform horsegpt.notify(case when v_me = b.booker_id then o.owner_id else b.booker_id end, 'reminders', 'booking_cancelled', 'Cancelled: ' || o.title, v_when || case when v_late then ' · Late cancel' else '' end, case when v_me = b.booker_id then '/book/manage' else '/book' end, v_me, 'booking', p_id);
  else
    raise exception 'HG_BAD_STATUS' using errcode = '22023';
  end if;
  if p_status in ('declined', 'cancelled') then
    -- A pack gets its visit back, except when the member cancelled later than the pro allows.
    if b.pass_id is not null and not v_late then update horsegpt.biz_passes x set used = greatest(0, x.used - 1) where x.id = b.pass_id; end if;
    perform horsegpt.biz_tell_waiting(o.id, b.starts_at);
  end if;
  return p_status;
end $$;

-- Moves a booking to another open time. When the member moves it, it waits for a yes again unless this pro says yes at once.
create or replace function horsegpt.booking_move(p_id uuid, p_starts_at timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.offer_bookings%rowtype; o horsegpt.booking_offers%rowtype; v_slot record; v_status text;
begin
  select * into b from horsegpt.offer_bookings where id = p_id for update;
  select * into o from horsegpt.booking_offers where id = b.offer_id;
  perform horsegpt.biz_need(b.id is not null and v_me in (b.booker_id, o.owner_id), 'HG_NOT_FOUND');
  perform horsegpt.biz_need(b.status in ('requested', 'confirmed') and b.starts_at > now(), 'HG_CLOSED');
  perform horsegpt.biz_need(v_me = o.owner_id or b.starts_at > now() + make_interval(hours => o.cancel_hours), 'HG_TOO_LATE');
  perform pg_advisory_xact_lock(hashtext(o.id::text || p_starts_at::text));
  select * into v_slot from horsegpt.booking_open_slots(o.id, (p_starts_at at time zone o.tz)::date, 1) s where s.starts_at = p_starts_at;
  if v_slot.starts_at is null then raise exception 'HG_TAKEN' using errcode = '23P01'; end if;
  v_status := case when v_me = o.owner_id or o.yes_at_once then b.status else 'requested' end;
  update horsegpt.offer_bookings set starts_at = p_starts_at, ends_at = v_slot.ends_at, status = v_status, reminded_at = null, updated_at = now() where id = b.id;
  perform horsegpt.notify(case when v_me = b.booker_id then o.owner_id else b.booker_id end, 'reminders', 'booking_moved', 'Moved: ' || o.title, 'Now ' || to_char(p_starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM'), case when v_me = b.booker_id then '/book/manage' else '/book' end, v_me, 'booking', b.id);
  perform horsegpt.biz_tell_waiting(o.id, b.starts_at);
  return v_status;
end $$;

-- After the time: it happened, or somebody didn't come. Each side can only say it about the other, and a pro who was there can say so.
create or replace function horsegpt.booking_outcome(p_id uuid, p_outcome text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.offer_bookings%rowtype; o horsegpt.booking_offers%rowtype;
begin
  select * into b from horsegpt.offer_bookings where id = p_id for update;
  select * into o from horsegpt.booking_offers where id = b.offer_id;
  perform horsegpt.biz_need(b.id is not null and ((p_outcome in ('done', 'client_no_show') and o.owner_id = v_me) or (p_outcome = 'pro_no_show' and b.booker_id = v_me)), 'HG_NOT_FOUND');
  perform horsegpt.biz_need(b.status = 'confirmed' and (b.outcome is null or (b.outcome = 'pro_no_show' and p_outcome = 'done')), 'HG_CLOSED');
  perform horsegpt.biz_need(b.starts_at < now(), 'HG_TOO_SOON');
  -- The two disagree: both answers stay on the booking, and a pack visit that was given back is taken again.
  if b.outcome = 'pro_no_show' then
    update horsegpt.offer_bookings set outcome = 'disputed', updated_at = now() where id = p_id;
    if b.pass_id is not null then update horsegpt.biz_passes x set used = least(x.total, x.used + 1) where x.id = b.pass_id; end if;
    perform horsegpt.notify(b.booker_id, 'reminders', 'booking_disputed', 'They say they were there: ' || o.title, 'Message them to sort it out.', '/book', v_me, 'booking', b.id);
    return;
  end if;
  update horsegpt.offer_bookings set outcome = p_outcome, updated_at = now() where id = p_id;
  if p_outcome = 'pro_no_show' and b.pass_id is not null then update horsegpt.biz_passes x set used = greatest(0, x.used - 1) where x.id = b.pass_id; end if;
  if v_me = o.owner_id then
    perform horsegpt.notify(b.booker_id, 'reminders', 'booking_' || p_outcome, case p_outcome when 'done' then 'How did it go? ' else 'Marked as missed: ' end || o.title, case when p_outcome = 'done' then 'Leave a review.' end, coalesce((select '/profiles/' || p.slug || '#reviews' from horsegpt.profiles p where p.id = o.profile_id), '/book'), v_me, 'booking', b.id);
  else
    perform horsegpt.notify(o.owner_id, 'reminders', 'booking_pro_no_show', 'A client says you didn''t come: ' || o.title, 'If you were there, say so on the booking.', '/book/manage', v_me, 'booking', b.id);
  end if;
end $$;

-- What the booking screens add to each booking I can see: the address, who it is with, and what can still be done.
create or replace function horsegpt.booking_extras()
returns table (id uuid, address text, late_cancel boolean, outcome text, by_pass boolean, page_slug text, page_name text, cancel_hours integer, again_weeks integer, reviewed boolean, handle text)
language sql stable security definer set search_path = '' as $$
  select b.id, b.address, b.late_cancel, b.outcome, b.pass_id is not null, p.slug, p.name, o.cancel_hours, o.again_weeks, exists (select 1 from horsegpt.biz_reviews r where r.profile_id = p.id and r.reviewer_id = b.booker_id and r.dropped_at is null),
         case when o.owner_id = (select auth.uid()) and not horsegpt.is_minor_account(b.booker_id) then (select h.handle from horsegpt.handles h where h.target_kind = 'member' and h.target_id = b.booker_id) end
    from horsegpt.offer_bookings b join horsegpt.booking_offers o on o.id = b.offer_id left join horsegpt.profiles p on p.id = o.profile_id
   where (b.booker_id = (select auth.uid()) or o.owner_id = (select auth.uid())) and b.starts_at > now() - interval '120 days' order by b.starts_at desc limit 500;
$$;

create or replace function horsegpt.biz_day_off_set(p_from date, p_to date, p_why text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_me uuid := (select auth.uid());
begin
  perform horsegpt.biz_need(horsegpt.is_member(), 'HG_SIGN_IN');
  perform horsegpt.biz_need(p_from is not null and p_to >= p_from and p_to >= current_date and p_to < current_date + 731, 'HG_BAD_DAY');
  perform horsegpt.biz_need((select count(*) from horsegpt.biz_days_off f where f.owner_id = v_me and f.to_on >= current_date) < 100, 'HG_DAY_LIMIT');
  insert into horsegpt.biz_days_off (owner_id, from_on, to_on, why) values (v_me, p_from, p_to, nullif(left(btrim(coalesce(p_why, '')), 120), '')) returning id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.biz_day_off_drop(p_id uuid)
returns void language sql security definer set search_path = '' as $$ delete from horsegpt.biz_days_off f where f.id = p_id and f.owner_id = (select auth.uid()); $$;

-- Gives a client a pack they already paid the pro for.
create or replace function horsegpt.biz_pass_give(p_offer uuid, p_client uuid, p_total integer, p_note text default null, p_until date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_user uuid; o horsegpt.booking_offers%rowtype;
begin
  select * into o from horsegpt.booking_offers x where x.id = p_offer and x.owner_id = (select auth.uid());
  perform horsegpt.biz_need(o.id is not null, 'HG_NOT_YOURS');
  select c.user_id into v_user from horsegpt.biz_clients c where c.id = p_client and c.profile_id = o.profile_id;
  perform horsegpt.biz_need(v_user is not null and p_total between 1 and 500 and (p_until is null or p_until >= current_date), 'HG_NOT_A_MEMBER');
  insert into horsegpt.biz_passes (offer_id, holder_id, total, note, good_until) values (p_offer, v_user, p_total, nullif(left(btrim(coalesce(p_note, '')), 200), ''), p_until) returning id into v_id;
  perform horsegpt.notify(v_user, 'reminders', 'pass_given', 'You have a pack of ' || p_total || ': ' || o.title, null, '/book/' || o.id, (select auth.uid()), 'booking_offer', o.id);
  return v_id;
end $$;

-- Once a day: time to book again, and a paper about to run out. Only the app's own timer runs it.
create or replace function horsegpt.run_directory_reminders()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n int := 0;
begin
  for r in select b.id, b.booker_id, o.id as offer, o.title from horsegpt.offer_bookings b join horsegpt.booking_offers o on o.id = b.offer_id
      where b.status = 'confirmed' and b.nudged_at is null and o.active and o.again_weeks is not null and b.starts_at < now() and b.starts_at + make_interval(weeks => o.again_weeks) between now() - interval '14 days' and now() + interval '7 days'
        and coalesce(b.outcome, 'done') = 'done' and not exists (select 1 from horsegpt.offer_bookings l where l.offer_id = o.id and l.booker_id = b.booker_id and l.starts_at > b.starts_at and l.status in ('requested', 'confirmed')) limit 500 loop
    perform horsegpt.notify(r.booker_id, 'reminders', 'booking_again', 'Time to book again: ' || r.title, null, '/book/' || r.offer, null, 'booking_offer', r.offer);
    update horsegpt.offer_bookings set nudged_at = now() where id = r.id; v_n := v_n + 1;
  end loop;
  for r in select c.id, c.name, c.runs_out, p.owner_id, p.id as page from horsegpt.biz_papers c join horsegpt.profiles p on p.id = c.profile_id
      where c.warned_at is null and c.runs_out between current_date and current_date + horsegpt.setting_int('credential_warn_days', 30) and p.claim_status in ('claimed', 'verified') limit 500 loop
    perform horsegpt.notify(r.owner_id, 'reminders', 'paper_runs_out', r.name || ' runs out ' || to_char(r.runs_out, 'Mon DD'), 'It comes off your page that day unless you update it.', '/directory/pro/' || r.page || '/page', null, 'profile', r.page);
    update horsegpt.biz_papers set warned_at = now() where id = r.id; v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function horsegpt.booking_rules_set(uuid, jsonb), horsegpt.booking_rules(uuid), horsegpt.biz_book(uuid, timestamptz, jsonb), horsegpt.biz_tell_waiting(uuid, timestamptz), horsegpt.biz_wait(uuid, date, boolean), horsegpt.booking_move(uuid, timestamptz), horsegpt.booking_outcome(uuid, text),
  horsegpt.booking_extras(), horsegpt.biz_day_off_set(date, date, text), horsegpt.biz_day_off_drop(uuid), horsegpt.biz_pass_give(uuid, uuid, integer, text, date), horsegpt.run_directory_reminders(), horsegpt.biz_tell_parents(uuid), horsegpt.child_bookings() from public, anon, authenticated;
grant execute on function horsegpt.booking_rules_set(uuid, jsonb), horsegpt.booking_rules(uuid), horsegpt.biz_book(uuid, timestamptz, jsonb), horsegpt.biz_wait(uuid, date, boolean), horsegpt.booking_move(uuid, timestamptz), horsegpt.booking_outcome(uuid, text), horsegpt.booking_extras(),
  horsegpt.biz_day_off_set(date, date, text), horsegpt.biz_day_off_drop(uuid), horsegpt.biz_pass_give(uuid, uuid, integer, text, date), horsegpt.child_bookings() to authenticated;
grant execute on function horsegpt.run_directory_reminders() to service_role;
