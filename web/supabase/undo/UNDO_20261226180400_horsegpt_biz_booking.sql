-- Undo for 20261226180400_horsegpt_biz_booking: puts back the functions that were there before and takes away the new ones.
begin;
CREATE OR REPLACE FUNCTION horsegpt.booking_open_slots(p_offer uuid, p_from date DEFAULT CURRENT_DATE, p_days integer DEFAULT 14)
 RETURNS TABLE(starts_at timestamp with time zone, ends_at timestamp with time zone, spots_left integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with o as (
    select * from horsegpt.booking_offers bo
    where bo.id = p_offer and horsegpt.is_member() and horsegpt.test_row_visible(bo.owner_id) and (bo.active or bo.owner_id = (select auth.uid()))
  ), d as (
    select (p_from + g)::date as day from generate_series(0, least(greatest(coalesce(p_days, 14), 1), 31) - 1) g
  ), w as (
    select o.id, o.minutes, o.capacity, o.tz, d.day, (t->>'start')::time as st, (case when t->>'end' = '24:00' then '23:59:59' else t->>'end' end)::time as en
    from o cross join d cross join lateral jsonb_array_elements(o.open_times) t
    where (t->>'dow')::int = extract(dow from d.day)::int
  ), s as (
    select w.id, w.capacity, (w.day + w.st + make_interval(mins => w.minutes * k)) as local_start, w.minutes, w.tz
    from w cross join lateral generate_series(0, greatest(floor(extract(epoch from (w.en - w.st)) / 60 / w.minutes)::int - 1, -1)) k
  )
  select (s.local_start at time zone s.tz) as starts_at,
         ((s.local_start + make_interval(mins => s.minutes)) at time zone s.tz) as ends_at,
         s.capacity - (select count(*)::int from horsegpt.offer_bookings b
                       where b.offer_id = s.id and b.status in ('requested', 'confirmed')
                         and b.starts_at = (s.local_start at time zone s.tz)) as spots_left
  from s
  where (s.local_start at time zone s.tz) > now()
    and s.capacity > (select count(*) from horsegpt.offer_bookings b
                      where b.offer_id = s.id and b.status in ('requested', 'confirmed')
                        and b.starts_at = (s.local_start at time zone s.tz))
  order by 1;
$function$;
CREATE OR REPLACE FUNCTION horsegpt.booking_request(p_offer uuid, p_starts_at timestamp with time zone, p_horse text DEFAULT NULL::text, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); o record; v_id uuid; v_slot record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from horsegpt.booking_offers where id = p_offer and active;
  if o.id is null then raise exception 'HG_NOT_FOUND: this booking is not open' using errcode = 'P0002'; end if;
  if o.owner_id = v_me then raise exception 'HG_OWN: you can''t book your own slot' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.offer_bookings where booker_id = v_me and created_at > now() - interval '1 day') >= horsegpt.setting_int('booking_requests_per_day', 20) then
    raise exception 'HG_LIMIT: % bookings a day', horsegpt.setting_int('booking_requests_per_day', 20) using errcode = '54000';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_offer::text || p_starts_at::text));
  select * into v_slot from horsegpt.booking_open_slots(p_offer, (p_starts_at at time zone o.tz)::date, 1) s where s.starts_at = p_starts_at;
  if v_slot.starts_at is null then raise exception 'HG_TAKEN: that time is no longer open' using errcode = '23P01'; end if;
  if exists (select 1 from horsegpt.offer_bookings where offer_id = p_offer and booker_id = v_me and starts_at = p_starts_at and status in ('requested', 'confirmed')) then
    raise exception 'HG_DUP: you already asked for this time' using errcode = '23505';
  end if;
  insert into horsegpt.offer_bookings (offer_id, booker_id, starts_at, ends_at, horse_name, note)
  values (p_offer, v_me, p_starts_at, v_slot.ends_at, nullif(left(btrim(p_horse), 120), ''), nullif(left(btrim(p_note), 1000), ''))
  returning id into v_id;
  perform horsegpt.notify(o.owner_id, 'reminders', 'booking_request', 'New booking request: ' || o.title,
    to_char(p_starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM') || coalesce(' · ' || nullif(btrim(p_horse), ''), ''),
    '/book/manage', v_me, 'booking', v_id);
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.booking_set_status(p_id uuid, p_status text, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); b record; o record; v_when text;
begin
  select * into b from horsegpt.offer_bookings where id = p_id;
  if b.id is null then raise exception 'HG_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into o from horsegpt.booking_offers where id = b.offer_id;
  v_when := to_char(b.starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM');
  if p_status in ('confirmed', 'declined') then
    if o.owner_id <> v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if b.status not in ('requested', 'confirmed') then raise exception 'HG_CLOSED: this booking was already closed' using errcode = '22023'; end if;
    update horsegpt.offer_bookings set status = p_status, owner_note = nullif(left(btrim(p_note), 500), ''), updated_at = now() where id = p_id;
    perform horsegpt.notify(b.booker_id, 'reminders', 'booking_' || p_status,
      (case p_status when 'confirmed' then 'Booked: ' else 'Not available: ' end) || o.title,
      v_when || coalesce(' · ' || nullif(btrim(p_note), ''), ''), '/book', v_me, 'booking', p_id);
  elsif p_status = 'cancelled' then
    if b.booker_id <> v_me and o.owner_id <> v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if b.status in ('declined', 'cancelled') then return b.status; end if;
    update horsegpt.offer_bookings set status = 'cancelled', updated_at = now() where id = p_id;
    perform horsegpt.notify(case when v_me = b.booker_id then o.owner_id else b.booker_id end, 'reminders', 'booking_cancelled',
      'Cancelled: ' || o.title, v_when, case when v_me = b.booker_id then '/book/manage' else '/book' end, v_me, 'booking', p_id);
  else
    raise exception 'HG_BAD_STATUS' using errcode = '22023';
  end if;
  return p_status;
end $function$;
drop function if exists horsegpt.run_directory_reminders();
drop function if exists horsegpt.biz_pass_give(uuid,uuid,integer,text,date);
drop function if exists horsegpt.biz_day_off_drop(uuid);
drop function if exists horsegpt.biz_day_off_set(date,date,text);
drop function if exists horsegpt.booking_extras();
drop function if exists horsegpt.booking_outcome(uuid,text);
drop function if exists horsegpt.booking_move(uuid,timestamp with time zone);
drop function if exists horsegpt.biz_wait(uuid,date,boolean);
drop function if exists horsegpt.biz_tell_waiting(uuid,timestamp with time zone);
drop function if exists horsegpt.biz_book(uuid,timestamp with time zone,jsonb);
drop function if exists horsegpt.child_bookings();
drop function if exists horsegpt.biz_tell_parents(uuid);
drop function if exists horsegpt.booking_rules(uuid);
drop function if exists horsegpt.booking_rules_set(uuid,jsonb);
commit;
