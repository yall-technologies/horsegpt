-- The hauling board from first ask to delivered, reviews after a haul, and travel stops members can rate, keep and correct. No money moves here.
-- Additive. Undo: supabase/undo/UNDO_20261226060200_horsegpt_travel_board.sql

alter table horsegpt.haul_posts add column if not exists price_cents integer check (price_cents between 0 and 10000000);
alter table horsegpt.haul_posts add column if not exists price_kind text check (price_kind in ('total', 'per_horse', 'per_mile', 'share_fuel', 'ask'));
alter table horsegpt.haul_posts add column if not exists trailer_type text check (trailer_type in ('bumper_pull', 'gooseneck', 'stock', 'box_stall', 'living_quarters', 'van', 'any'));
alter table horsegpt.haul_posts add column if not exists updated_at timestamptz;

create table if not exists horsegpt.haul_requests (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.haul_posts (id) on delete cascade,
  hauler uuid not null references auth.users (id) on delete cascade,
  rider uuid not null references auth.users (id) on delete cascade,
  sent_by uuid not null references auth.users (id) on delete cascade,
  horses integer not null check (horses between 1 and 30),
  pickup_place text check (char_length(pickup_place) <= 200),
  dropoff_place text check (char_length(dropoff_place) <= 200),
  message text check (char_length(message) <= 1000),
  quote_cents integer check (quote_cents between 0 and 10000000),
  quote_note text check (char_length(quote_note) <= 500),
  status text not null default 'asked' check (status in ('asked', 'quoted', 'accepted', 'declined', 'cancelled', 'done')),
  trip_id uuid references horsegpt.trips (id) on delete set null,
  hauler_done_at timestamptz,
  rider_done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (hauler <> rider)
);
create unique index if not exists haul_requests_once_idx on horsegpt.haul_requests (post_id, sent_by) where status in ('asked', 'quoted', 'accepted');
create index if not exists haul_requests_hauler_idx on horsegpt.haul_requests (hauler, created_at desc);
create index if not exists haul_requests_rider_idx on horsegpt.haul_requests (rider, created_at desc);
create index if not exists haul_requests_sent_idx on horsegpt.haul_requests (sent_by, created_at desc);
create index if not exists haul_requests_trip_idx on horsegpt.haul_requests (trip_id) where trip_id is not null;
comment on table horsegpt.haul_requests is 'A request for a place on a haul, or an offer to haul: asked, quoted, accepted, done. Only the two people read it.';

create table if not exists horsegpt.haul_request_horses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references horsegpt.haul_requests (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 120),
  feed_notes text check (char_length(feed_notes) <= 1000),
  care_notes text check (char_length(care_notes) <= 1000)
);
create index if not exists haul_request_horses_req_idx on horsegpt.haul_request_horses (request_id);
create index if not exists haul_request_horses_animal_idx on horsegpt.haul_request_horses (animal_id) where animal_id is not null;
comment on table horsegpt.haul_request_horses is 'The horses on a haul request, with what they eat and need.';

create table if not exists horsegpt.haul_reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references horsegpt.haul_requests (id) on delete cascade,
  by_user uuid not null references auth.users (id) on delete cascade,
  about_user uuid not null references auth.users (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  body text check (char_length(body) <= 1000),
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, by_user)
);
create index if not exists haul_reviews_about_idx on horsegpt.haul_reviews (about_user, created_at desc);
create index if not exists haul_reviews_by_idx on horsegpt.haul_reviews (by_user, created_at desc);
comment on table horsegpt.haul_reviews is 'What the two people on a finished haul say about each other.';

create table if not exists horsegpt.stop_reviews (
  id uuid primary key default gen_random_uuid(),
  stop_id uuid not null references horsegpt.travel_stops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  body text check (char_length(body) <= 1000),
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stop_id, user_id)
);
create index if not exists stop_reviews_user_idx on horsegpt.stop_reviews (user_id, created_at desc);
comment on table horsegpt.stop_reviews is 'What members say about a travel stop.';

create table if not exists horsegpt.stop_saves (
  id uuid primary key default gen_random_uuid(),
  stop_id uuid not null references horsegpt.travel_stops (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, stop_id)
);
create index if not exists stop_saves_stop_idx on horsegpt.stop_saves (stop_id);
comment on table horsegpt.stop_saves is 'Travel stops a member keeps. Only they read them.';

create table if not exists horsegpt.stop_fixes (
  id uuid primary key default gen_random_uuid(),
  stop_id uuid not null references horsegpt.travel_stops (id) on delete cascade,
  sent_by uuid references auth.users (id) on delete cascade,
  field text not null check (field in ('name', 'city', 'phone', 'website', 'stalls', 'price_note', 'notes', 'closed')),
  value text not null check (char_length(btrim(value)) between 1 and 1000),
  status text not null default 'open' check (status in ('open', 'taken', 'declined')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists stop_fixes_open_idx on horsegpt.stop_fixes (created_at) where status = 'open';
create index if not exists stop_fixes_stop_idx on horsegpt.stop_fixes (stop_id);
create index if not exists stop_fixes_by_idx on horsegpt.stop_fixes (sent_by, created_at desc);
comment on table horsegpt.stop_fixes is 'Corrections members sent about a travel stop, and what staff decided.';

create trigger haul_posts_touch before update on horsegpt.haul_posts for each row execute function horsegpt.touch_updated_at();
create trigger haul_requests_touch before update on horsegpt.haul_requests for each row execute function horsegpt.touch_updated_at();

-- Reviews members reported. Its own list, because the shared reports table only takes the kinds it was made with.
create table if not exists horsegpt.review_reports (
  id uuid primary key default gen_random_uuid(),
  haul_review_id uuid references horsegpt.haul_reviews (id) on delete cascade,
  stop_review_id uuid references horsegpt.stop_reviews (id) on delete cascade,
  reporter uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other')),
  note text check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'hidden', 'left_up')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((haul_review_id is null) <> (stop_review_id is null))
);
create unique index if not exists review_reports_haul_once_idx on horsegpt.review_reports (haul_review_id, reporter) where status = 'open' and haul_review_id is not null;
create unique index if not exists review_reports_stop_once_idx on horsegpt.review_reports (stop_review_id, reporter) where status = 'open' and stop_review_id is not null;
create index if not exists review_reports_open_idx on horsegpt.review_reports (created_at) where status = 'open';
create index if not exists review_reports_haul_idx on horsegpt.review_reports (haul_review_id);
create index if not exists review_reports_stop_idx on horsegpt.review_reports (stop_review_id);
create index if not exists review_reports_by_idx on horsegpt.review_reports (reporter, created_at desc);
create index if not exists review_reports_decided_idx on horsegpt.review_reports (decided_by) where decided_by is not null;
comment on table horsegpt.review_reports is 'Haul and stop reviews a member reported, and what staff decided. Only staff and the member who reported read a line.';

alter table horsegpt.review_reports enable row level security;
alter table horsegpt.review_reports force row level security;
create policy review_reports_read on horsegpt.review_reports for select to authenticated using (reporter = (select auth.uid()) or (select horsegpt.is_admin()));
alter table horsegpt.haul_requests enable row level security;
alter table horsegpt.haul_requests force row level security;
alter table horsegpt.haul_request_horses enable row level security;
alter table horsegpt.haul_request_horses force row level security;
alter table horsegpt.haul_reviews enable row level security;
alter table horsegpt.haul_reviews force row level security;
alter table horsegpt.stop_reviews enable row level security;
alter table horsegpt.stop_reviews force row level security;
alter table horsegpt.stop_saves enable row level security;
alter table horsegpt.stop_saves force row level security;
alter table horsegpt.stop_fixes enable row level security;
alter table horsegpt.stop_fixes force row level security;

create policy haul_requests_two on horsegpt.haul_requests for select to authenticated using ((select auth.uid()) in (hauler, rider));
create policy haul_request_horses_two on horsegpt.haul_request_horses for select to authenticated
  using (exists (select 1 from horsegpt.haul_requests r where r.id = request_id and (select auth.uid()) in (r.hauler, r.rider)));
create policy haul_reviews_read on horsegpt.haul_reviews for select to authenticated
  using (by_user = (select auth.uid()) or (select horsegpt.is_admin()) or (hidden_at is null and (select horsegpt.is_member()) and horsegpt.test_row_visible(by_user) and not horsegpt.blocked_either(by_user) and not horsegpt.is_minor_account(about_user)));
create policy stop_reviews_read on horsegpt.stop_reviews for select to authenticated
  using (user_id = (select auth.uid()) or (select horsegpt.is_admin()) or (hidden_at is null and (select horsegpt.is_member()) and horsegpt.test_row_visible(user_id) and not horsegpt.blocked_either(user_id)));
create policy stop_saves_mine on horsegpt.stop_saves for select to authenticated using (user_id = (select auth.uid()));
create policy stop_saves_add on horsegpt.stop_saves for insert to authenticated with check (user_id = (select auth.uid()) and (select horsegpt.is_member()) and exists (select 1 from horsegpt.travel_stops s where s.id = stop_id));
create policy stop_saves_drop on horsegpt.stop_saves for delete to authenticated using (user_id = (select auth.uid()));
create policy stop_fixes_read on horsegpt.stop_fixes for select to authenticated using (sent_by = (select auth.uid()) or (select horsegpt.is_admin()));

revoke all on horsegpt.haul_requests, horsegpt.haul_request_horses, horsegpt.haul_reviews, horsegpt.stop_reviews, horsegpt.stop_saves, horsegpt.stop_fixes, horsegpt.review_reports from public, anon, authenticated;
grant select on horsegpt.haul_request_horses, horsegpt.haul_reviews, horsegpt.stop_reviews, horsegpt.stop_saves, horsegpt.stop_fixes, horsegpt.review_reports to authenticated;
-- Every column but the places and the words: those come from haul_requests_mine, which leaves them out once the haul is over or somebody blocked.
grant select (id, post_id, hauler, rider, sent_by, horses, quote_cents, status, trip_id, hauler_done_at, rider_done_at, created_at, updated_at) on horsegpt.haul_requests to authenticated;
grant insert (stop_id), delete on horsegpt.stop_saves to authenticated;
grant select, insert, update, delete on horsegpt.haul_requests, horsegpt.haul_request_horses, horsegpt.haul_reviews, horsegpt.stop_reviews, horsegpt.stop_saves, horsegpt.stop_fixes, horsegpt.review_reports to service_role;

-- ---------- Requests ----------
create or replace function horsegpt._haul_taken(p_post uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(r.horses), 0)::integer from horsegpt.haul_requests r where r.post_id = p_post and r.status in ('accepted', 'done');
$$;
create or replace function horsegpt.haul_spaces_left(p_posts uuid[])
returns table (post_id uuid, spaces_left integer) language sql stable security definer set search_path = '' as $$
  select h.id, greatest(h.spaces - horsegpt._haul_taken(h.id), 0) from horsegpt.haul_posts h
   where h.id = any (p_posts) and h.spaces is not null and horsegpt.is_member() and (h.status = 'open' or h.created_by = (select auth.uid()));
$$;

-- p_horses: [{"animal_id": uuid or null, "name": text, "feed": text, "care": text}]. An offer to haul carries its price at once.
create or replace function horsegpt.haul_request_send(p_post uuid, p_horses jsonb, p_count integer, p_pickup text, p_dropoff text, p_message text, p_quote_cents integer default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); h horsegpt.haul_posts%rowtype; v_id uuid; v_why text; v_n integer; v_offer boolean; x jsonb; v_animal uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('haul_requests') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  select * into h from horsegpt.haul_posts where id = p_post and status = 'open' for update;
  if not found or h.leave_on < current_date - 1 then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if h.created_by = v_me then raise exception 'HG_OWN_ITEM' using errcode = '22023'; end if;
  v_why := horsegpt.dm_can_message(h.created_by);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if (select count(*) from horsegpt.haul_requests r where r.sent_by = v_me and r.created_at > now() - interval '1 day') >= horsegpt.setting_int('haul_requests_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('haul_requests_per_day') using errcode = '54000';
  end if;
  v_offer := h.kind = 'need_ride';
  if v_offer and p_quote_cents is null then raise exception 'HG_NEED_PRICE' using errcode = '22023'; end if;
  v_n := case when v_offer then coalesce(p_count, h.spaces, 1) else greatest(jsonb_array_length(coalesce(p_horses, '[]'::jsonb)), 1) end;
  if h.spaces is not null and v_n > h.spaces - horsegpt._haul_taken(p_post) then raise exception 'HG_FULL' using errcode = '22023'; end if;
  insert into horsegpt.haul_requests (post_id, hauler, rider, sent_by, horses, pickup_place, dropoff_place, message, quote_cents, status)
  values (p_post, case when v_offer then v_me else h.created_by end, case when v_offer then h.created_by else v_me end, v_me, v_n,
          nullif(btrim(p_pickup), ''), nullif(btrim(p_dropoff), ''), nullif(btrim(p_message), ''), case when v_offer then p_quote_cents end, case when v_offer then 'quoted' else 'asked' end)
  returning id into v_id;
  if not v_offer then
    for x in select * from jsonb_array_elements(coalesce(p_horses, '[]'::jsonb)) loop
      v_animal := (x ->> 'animal_id')::uuid;
      if v_animal is not null and not horsegpt.can_edit_animal(v_animal) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
      insert into horsegpt.haul_request_horses (request_id, animal_id, horse_name, feed_notes, care_notes)
      values (v_id, v_animal, btrim(x ->> 'name'), nullif(btrim(x ->> 'feed'), ''), nullif(btrim(x ->> 'care'), ''));
    end loop;
  end if;
  perform horsegpt._travel_notify(h.created_by, 'haul_request', horsegpt._travel_name(h.created_by, v_me) || case when v_offer then ' offered to haul for you' else ' asked for a place on your haul' end,
    left(p_message, 200), '/travel/haul/requests#r-' || v_id, 'haul_request', v_id);
  return v_id;
end $$;

create or replace function horsegpt.haul_request_quote(p_id uuid, p_cents integer, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.haul_requests%rowtype; v_why text;
begin
  select * into r from horsegpt.haul_requests where id = p_id for update;
  if not found or r.hauler <> v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if r.status not in ('asked', 'quoted') or p_cents is null then raise exception 'HG_WRONG_STEP' using errcode = '22023'; end if;
  v_why := horsegpt.dm_can_message(r.rider);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  update horsegpt.haul_requests set quote_cents = p_cents, quote_note = nullif(btrim(p_note), ''), status = 'quoted' where id = p_id;
  perform horsegpt._travel_notify(r.rider, 'haul_quote', horsegpt._travel_name(r.rider, v_me) || ' sent you a price for the haul', left(p_note, 200), '/travel/haul/requests#r-' || p_id, 'haul_request', p_id);
end $$;

-- accept (the horse's side, once there is a price), decline, cancel, or done. A haul is done when both say so.
create or replace function horsegpt.haul_request_answer(p_id uuid, p_what text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.haul_requests%rowtype; h horsegpt.haul_posts%rowtype; v_other uuid; v_status text; v_why text;
begin
  select * into r from horsegpt.haul_requests where id = p_id;
  if not found or v_me not in (r.hauler, r.rider) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  select * into h from horsegpt.haul_posts where id = r.post_id for update;
  select * into r from horsegpt.haul_requests where id = p_id for update;
  v_other := case when v_me = r.hauler then r.rider else r.hauler end;
  if p_what = 'accept' then
    if v_me <> r.rider or r.status <> 'quoted' then raise exception 'HG_WRONG_STEP' using errcode = '22023'; end if;
    v_why := horsegpt.dm_can_message(v_other);
    if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
    if h.spaces is not null and r.horses > h.spaces - horsegpt._haul_taken(h.id) then raise exception 'HG_FULL' using errcode = '22023'; end if;
    v_status := 'accepted';
  elsif p_what = 'decline' then
    if r.status not in ('asked', 'quoted') then raise exception 'HG_WRONG_STEP' using errcode = '22023'; end if;
    v_status := 'declined';
  elsif p_what = 'cancel' then
    if r.status <> 'accepted' or r.hauler_done_at is not null or r.rider_done_at is not null then raise exception 'HG_WRONG_STEP' using errcode = '22023'; end if;
    v_status := 'cancelled';
  elsif p_what = 'done' then
    if r.status <> 'accepted' then raise exception 'HG_WRONG_STEP' using errcode = '22023'; end if;
    if h.leave_on > current_date + 1 then raise exception 'HG_TOO_SOON' using errcode = '22023'; end if;
    if v_me = r.hauler then r.hauler_done_at := coalesce(r.hauler_done_at, now()); else r.rider_done_at := coalesce(r.rider_done_at, now()); end if;
    v_status := case when r.hauler_done_at is not null and r.rider_done_at is not null then 'done' else 'accepted' end;
  else raise exception 'HG_WRONG_STEP' using errcode = '22023'; end if;
  update horsegpt.haul_requests set status = v_status, hauler_done_at = r.hauler_done_at, rider_done_at = r.rider_done_at,
    trip_id = case when v_status = 'cancelled' then null else trip_id end where id = p_id;
  if v_status = 'accepted' and p_what = 'accept' and (h.spaces is null and h.kind = 'need_ride' or horsegpt._haul_taken(h.id) >= h.spaces) then
    update horsegpt.haul_posts set status = 'closed' where id = h.id;
  elsif v_status = 'cancelled' then
    delete from horsegpt.trip_horses where request_id = p_id and status = 'listed';
    delete from horsegpt.trip_people p where p.trip_id = r.trip_id and p.user_id = r.rider and p.role = 'horse_owner'
       and not exists (select 1 from horsegpt.haul_requests o where o.trip_id = r.trip_id and o.rider = r.rider and o.id <> p_id and o.status in ('accepted', 'done'));
    if h.leave_on >= current_date then update horsegpt.haul_posts set status = 'open' where id = h.id and status = 'closed'; end if;
  end if;
  perform horsegpt._travel_notify(v_other, 'haul_answer', horsegpt._travel_name(v_other, v_me) || case p_what when 'accept' then ' agreed to the haul' when 'decline' then ' said no to the haul' when 'cancel' then ' called off the haul' else ' marked the haul done' end,
    null, '/travel/haul/requests#r-' || p_id, 'haul_request', p_id);
  return v_status;
end $$;

-- The hauler puts an agreed haul on one of their trips: the horses join the roster and their owner can follow it.
create or replace function horsegpt.haul_request_to_trip(p_id uuid, p_trip uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.haul_requests%rowtype; t horsegpt.trips%rowtype; v_name text;
begin
  select * into r from horsegpt.haul_requests where id = p_id for update;
  if not found or r.hauler <> v_me or coalesce(horsegpt.trip_role(p_trip), '') <> 'edit' then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if r.status <> 'accepted' or r.trip_id is not null then raise exception 'HG_WRONG_STEP' using errcode = '22023'; end if;
  select * into t from horsegpt.trips where id = p_trip;
  v_name := horsegpt._travel_name(null, r.rider); -- saved on the trip, where drivers and barn staff read it too
  if exists (select 1 from horsegpt.haul_request_horses x where x.request_id = p_id) then
    insert into horsegpt.trip_horses (trip_id, animal_id, horse_name, owner_name, owner_user, feed_notes, care_notes, pickup_place, dropoff_place, request_id)
    select p_trip, x.animal_id, x.horse_name, v_name, r.rider, x.feed_notes, x.care_notes, r.pickup_place, r.dropoff_place, p_id from horsegpt.haul_request_horses x where x.request_id = p_id
    on conflict (trip_id, animal_id) do update set owner_user = excluded.owner_user, owner_name = excluded.owner_name, request_id = excluded.request_id;
  else
    insert into horsegpt.trip_horses (trip_id, horse_name, owner_name, owner_user, pickup_place, dropoff_place, request_id)
    select p_trip, v_name || ', horse ' || n, v_name, r.rider, r.pickup_place, r.dropoff_place, p_id from generate_series(1, r.horses) n;
  end if;
  insert into horsegpt.trip_people (trip_id, user_id, role, status, share_until, added_by)
  values (p_trip, r.rider, 'horse_owner', 'accepted', coalesce(t.return_on, t.leave_on) + horsegpt.setting_int('trip_share_days'), v_me)
  on conflict (trip_id, user_id) do nothing;
  update horsegpt.haul_requests set trip_id = p_trip where id = p_id;
  perform horsegpt._travel_notify(r.rider, 'haul_on_trip', 'Your haul is on a trip you can follow', null, '/travel/trips/' || p_trip, 'trip', p_trip);
end $$;

create or replace function horsegpt.haul_requests_mine()
returns table (id uuid, post_id uuid, i_haul boolean, i_sent boolean, other_id uuid, other_name text, horses integer, horse_rows jsonb, pickup_place text, dropoff_place text, message text, quote_cents integer, quote_note text, status text,
  trip_id uuid, i_done boolean, they_done boolean, reviewed boolean, can_review boolean, from_city text, from_state text, to_city text, to_state text, leave_on date, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.post_id, r.hauler = me.uid, r.sent_by = me.uid, o.uid, coalesce(case when not horsegpt.blocked_either(o.uid) then horsegpt.travel_name(o.uid) end, 'A member'), r.horses,
         coalesce((select jsonb_agg(jsonb_build_object('name', x.horse_name, 'feed', x.feed_notes, 'care', x.care_notes) order by x.horse_name) from horsegpt.haul_request_horses x where x.request_id = r.id), '[]'::jsonb),
         case when w.mine or w.open then r.pickup_place end, case when w.mine or w.open then r.dropoff_place end, case when w.mine or w.open then r.message end,
         r.quote_cents, case when r.hauler = me.uid or w.sees then r.quote_note end, r.status, r.trip_id,
         case when r.hauler = me.uid then r.hauler_done_at else r.rider_done_at end is not null, case when r.hauler = me.uid then r.rider_done_at else r.hauler_done_at end is not null,
         exists (select 1 from horsegpt.haul_reviews v where v.request_id = r.id and v.by_user = me.uid), not horsegpt.is_minor_account(o.uid),
         h.from_city, h.from_state, h.to_city, h.to_state, h.leave_on, r.created_at
    from horsegpt.haul_requests r join horsegpt.haul_posts h on h.id = r.post_id cross join (select (select auth.uid()) as uid) me
    cross join lateral (select case when r.hauler = me.uid then r.rider else r.hauler end as uid) o
    cross join lateral (select horsegpt.trip_sees(o.uid) as sees) y
    -- The rider's places and words are for the hauler while the haul is on, not after it.
    cross join lateral (select me.uid in (r.rider, r.sent_by) as mine, y.sees, y.sees and r.status in ('asked', 'quoted', 'accepted') as open) w
   where me.uid in (r.hauler, r.rider) and horsegpt.is_member() order by r.created_at desc limit 200;
$$;

-- ---------- Haul reviews ----------
create or replace function horsegpt.haul_review_save(p_request uuid, p_stars integer, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.haul_requests%rowtype; v_about uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('haul_reviews') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  select * into r from horsegpt.haul_requests where id = p_request;
  if not found or v_me not in (r.hauler, r.rider) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if r.status <> 'done' then raise exception 'HG_WRONG_STEP' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.haul_reviews x where x.by_user = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('haul_reviews_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('haul_reviews_per_day') using errcode = '54000';
  end if;
  v_about := case when v_me = r.hauler then r.rider else r.hauler end;
  if horsegpt.is_minor_account(v_about) then raise exception 'HG_YOUNG: no reviews about a rider under 18' using errcode = '42501'; end if;
  insert into horsegpt.haul_reviews (request_id, by_user, about_user, stars, body) values (p_request, v_me, v_about, p_stars, nullif(btrim(p_body), ''))
  on conflict (request_id, by_user) do update set stars = excluded.stars, body = excluded.body, updated_at = now();
  perform horsegpt._travel_notify(v_about, 'haul_review', horsegpt._travel_name(v_about, v_me) || ' reviewed your haul', null, '/travel/haul/requests', 'haul_request', p_request);
end $$;
create or replace function horsegpt.haul_review_stats(p_users uuid[])
returns table (user_id uuid, stars numeric, reviews integer, hauls integer) language sql stable security definer set search_path = '' as $$
  select u.id, (select round(avg(v.stars), 1) from horsegpt.haul_reviews v where v.about_user = u.id and v.hidden_at is null and horsegpt.test_row_visible(v.by_user) and not horsegpt.is_minor_account(u.id)),
         (select count(*)::integer from horsegpt.haul_reviews v where v.about_user = u.id and v.hidden_at is null and horsegpt.test_row_visible(v.by_user) and not horsegpt.is_minor_account(u.id)),
         (select count(*)::integer from horsegpt.haul_requests r where r.hauler = u.id and r.status = 'done')
    from (select distinct unnest(p_users[1:200]) as id) u where horsegpt.is_member() and not horsegpt.blocked_either(u.id);
$$;
create or replace function horsegpt.haul_reviews_of(p_user uuid)
returns table (id uuid, stars smallint, body text, by_name text, mine boolean, created_at timestamptz) language sql stable security definer set search_path = '' as $$
  select v.id, v.stars, v.body, horsegpt.travel_name(v.by_user), v.by_user = (select auth.uid()), v.created_at from horsegpt.haul_reviews v
   where v.about_user = p_user and v.hidden_at is null and horsegpt.is_member() and not horsegpt.is_minor_account(p_user) and not horsegpt.blocked_either(p_user) and not horsegpt.blocked_either(v.by_user) and horsegpt.test_row_visible(v.by_user)
   order by v.created_at desc limit 100;
$$;

-- A member takes their own review away; staff hide somebody else's. One staff hid stays put, so it can't be taken away and written again.
create or replace function horsegpt.haul_review_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  delete from horsegpt.haul_reviews where id = p_id and by_user = v_me and hidden_at is null;
  if not found and horsegpt.is_admin() then perform horsegpt._review_hide(p_id, null, null); end if;
end $$;

-- ---------- Stops ----------
create or replace function horsegpt._stop_open(p_stop uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.travel_stops s where s.id = p_stop and (s.status = 'listed' or s.created_by = (select auth.uid()) or horsegpt.is_admin()));
$$;
create or replace function horsegpt.stop_review_save(p_stop uuid, p_stars integer, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('stop_reviews') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if not horsegpt._stop_open(p_stop) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.stop_reviews x where x.user_id = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('stop_reviews_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('stop_reviews_per_day') using errcode = '54000';
  end if;
  insert into horsegpt.stop_reviews (stop_id, user_id, stars, body) values (p_stop, v_me, p_stars, nullif(btrim(p_body), ''))
  on conflict (stop_id, user_id) do update set stars = excluded.stars, body = excluded.body, updated_at = now();
end $$;
create or replace function horsegpt.stop_review_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  delete from horsegpt.stop_reviews where id = p_id and user_id = v_me and hidden_at is null;
  if not found and horsegpt.is_admin() then perform horsegpt._review_hide(null, p_id, null); end if;
end $$;
create or replace function horsegpt.stop_review_stats(p_stops uuid[])
returns table (stop_id uuid, stars numeric, reviews integer) language sql stable security definer set search_path = '' as $$
  select v.stop_id, round(avg(v.stars), 1), count(*)::integer from horsegpt.stop_reviews v
   where v.stop_id = any (p_stops[1:500]) and v.hidden_at is null and horsegpt.is_member() and horsegpt.test_row_visible(v.user_id) and horsegpt._stop_open(v.stop_id) group by v.stop_id;
$$;
create or replace function horsegpt.stop_reviews_list(p_stop uuid)
returns table (id uuid, stars smallint, body text, by_name text, mine boolean, created_at timestamptz) language sql stable security definer set search_path = '' as $$
  select v.id, v.stars, v.body, horsegpt.travel_name(v.user_id), v.user_id = (select auth.uid()), v.created_at from horsegpt.stop_reviews v
   where v.stop_id = p_stop and v.hidden_at is null and horsegpt.is_member() and horsegpt._stop_open(p_stop) and horsegpt.test_row_visible(v.user_id) and not horsegpt.blocked_either(v.user_id)
   order by v.created_at desc limit 200;
$$;
create or replace function horsegpt.stop_fix_send(p_stop uuid, p_field text, p_value text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v text := btrim(p_value);
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('stop_reviews') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if not horsegpt._stop_open(p_stop) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if (p_field = 'stalls' and (v !~ '^[0-9]{1,4}$' or v::integer > 2000)) or (p_field = 'phone' and v !~ '^[0-9+() .-]{7,25}$') or (p_field = 'website' and (v !~ '^https://[^ ]{3,}$' or char_length(v) > 300))
     or (p_field = 'name' and char_length(v) not between 2 and 120) or (p_field = 'city' and char_length(v) > 80) or (p_field = 'price_note' and char_length(v) > 120) then
    raise exception 'HG_BAD_VALUE' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.stop_fixes x where x.sent_by = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('stop_fixes_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('stop_fixes_per_day') using errcode = '54000';
  end if;
  insert into horsegpt.stop_fixes (stop_id, sent_by, field, value) values (p_stop, v_me, p_field, v);
end $$;
-- Staff take a correction and it goes onto the stop. "Closed" hides the stop.
create or replace function horsegpt.stop_fix_decide(p_id uuid, p_take boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare f horsegpt.stop_fixes%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  select * into f from horsegpt.stop_fixes where id = p_id and status = 'open' for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_take then
    update horsegpt.travel_stops s set
      name = case when f.field = 'name' then f.value else s.name end, city = case when f.field = 'city' then f.value else s.city end, phone = case when f.field = 'phone' then f.value else s.phone end,
      website = case when f.field = 'website' then f.value else s.website end, stalls = case when f.field = 'stalls' then f.value::integer else s.stalls end,
      price_note = case when f.field = 'price_note' then f.value else s.price_note end, notes = case when f.field = 'notes' then f.value else s.notes end,
      status = case when f.field = 'closed' then 'hidden' else s.status end
     where s.id = f.stop_id;
  end if;
  update horsegpt.stop_fixes set status = case when p_take then 'taken' else 'declined' end, decided_by = (select auth.uid()), decided_at = now() where id = p_id;
end $$;

-- ---------- Reported reviews ----------
-- Staff hide a review: nobody but its writer and staff reads it, every open report on it closes, and the audit log keeps who did it.
create or replace function horsegpt._review_hide(p_haul uuid, p_stop uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  update horsegpt.haul_reviews set hidden_at = now() where id = p_haul and hidden_at is null;
  update horsegpt.stop_reviews set hidden_at = now() where id = p_stop and hidden_at is null;
  update horsegpt.review_reports set status = 'hidden', decided_by = v_me, decided_at = now() where status = 'open' and (haul_review_id = p_haul or stop_review_id = p_stop);
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after, reason)
  values (v_me, 'review.hide', case when p_haul is null then 'stop_review' else 'haul_review' end, coalesce(p_haul, p_stop)::text, '{"hidden": true}'::jsonb, nullif(left(btrim(p_note), 500), ''));
end $$;
-- Report a review. The same reasons, daily limit and urgent alert to staff as every other report.
create or replace function horsegpt.review_report_send(p_kind text, p_id uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_by uuid; v_report uuid; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.review_reports x where x.reporter = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('reports_per_day', 10) then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('reports_per_day', 10) using errcode = '54000';
  end if;
  if p_kind = 'haul' then select v.by_user into v_by from horsegpt.haul_reviews v where v.id = p_id and v.hidden_at is null;
  elsif p_kind = 'stop' then select v.user_id into v_by from horsegpt.stop_reviews v where v.id = p_id and v.hidden_at is null; end if;
  if v_by is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if v_by = v_me then raise exception 'HG_NOT_YOURS: that is your own review' using errcode = '22023'; end if;
  insert into horsegpt.review_reports (haul_review_id, stop_review_id, reporter, reason, note)
  values (case when p_kind = 'haul' then p_id end, case when p_kind = 'stop' then p_id end, v_me, p_reason, nullif(left(btrim(p_note), 1000), ''))
  on conflict do nothing returning id into v_report;
  if v_report is not null and p_reason in ('minor', 'animal_welfare') then
    for r in select ad.user_id from horsegpt.admins ad loop
      perform horsegpt.notify(r.user_id, 'safety', 'urgent_report', case p_reason when 'minor' then 'Urgent report: a minor may be at risk' else 'Urgent report: animal welfare' end,
        null, '/travel/stops/review', null, 'review_report', v_report);
    end loop;
  end if;
end $$;
-- What staff have to decide, urgent ones first, one line for each review.
create or replace function horsegpt.review_reports_open()
returns table (kind text, review_id uuid, stars smallint, body text, by_name text, about_name text, reasons text[], notes text[], reports integer, urgent boolean, first_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select case when x.haul_review_id is null then 'stop' else 'haul' end, coalesce(x.haul_review_id, x.stop_review_id), max(coalesce(h.stars, s.stars)), max(coalesce(h.body, s.body)),
           max(horsegpt.display_name(coalesce(h.by_user, s.user_id))), max(coalesce(horsegpt.display_name(h.about_user), t.name)),
           array_agg(distinct x.reason), array_remove(array_agg(x.note order by x.created_at), null), count(*)::integer, bool_or(x.reason in ('minor', 'animal_welfare')), min(x.created_at)
      from horsegpt.review_reports x left join horsegpt.haul_reviews h on h.id = x.haul_review_id left join horsegpt.stop_reviews s on s.id = x.stop_review_id left join horsegpt.travel_stops t on t.id = s.stop_id
     where x.status = 'open' group by x.haul_review_id, x.stop_review_id order by 10 desc, 11;
end $$;
create or replace function horsegpt.review_report_decide(p_kind text, p_id uuid, p_hide boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.review_reports x where x.status = 'open' and p_id = case p_kind when 'haul' then x.haul_review_id else x.stop_review_id end) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;
  if p_hide then perform horsegpt._review_hide(case when p_kind = 'haul' then p_id end, case when p_kind <> 'haul' then p_id end, p_note); return; end if;
  update horsegpt.review_reports x set status = 'left_up', decided_by = v_me, decided_at = now() where x.status = 'open' and p_id = case p_kind when 'haul' then x.haul_review_id else x.stop_review_id end;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after, reason)
  values (v_me, 'review.left_up', p_kind || '_review', p_id::text, '{"hidden": false}'::jsonb, nullif(left(btrim(p_note), 500), ''));
end $$;

revoke all on function horsegpt._haul_taken(uuid), horsegpt._stop_open(uuid), horsegpt._review_hide(uuid, uuid, text) from public, anon, authenticated;
revoke all on function horsegpt.haul_spaces_left(uuid[]), horsegpt.haul_request_send(uuid, jsonb, integer, text, text, text, integer), horsegpt.haul_request_quote(uuid, integer, text), horsegpt.haul_request_answer(uuid, text),
  horsegpt.haul_request_to_trip(uuid, uuid), horsegpt.haul_requests_mine(), horsegpt.haul_review_save(uuid, integer, text), horsegpt.haul_review_stats(uuid[]), horsegpt.haul_reviews_of(uuid), horsegpt.haul_review_drop(uuid),
  horsegpt.review_report_send(text, uuid, text, text), horsegpt.review_reports_open(), horsegpt.review_report_decide(text, uuid, boolean, text),
  horsegpt.stop_review_save(uuid, integer, text), horsegpt.stop_review_drop(uuid), horsegpt.stop_review_stats(uuid[]), horsegpt.stop_reviews_list(uuid), horsegpt.stop_fix_send(uuid, text, text), horsegpt.stop_fix_decide(uuid, boolean) from public, anon;
grant execute on function horsegpt.haul_spaces_left(uuid[]), horsegpt.haul_request_send(uuid, jsonb, integer, text, text, text, integer), horsegpt.haul_request_quote(uuid, integer, text), horsegpt.haul_request_answer(uuid, text),
  horsegpt.haul_request_to_trip(uuid, uuid), horsegpt.haul_requests_mine(), horsegpt.haul_review_save(uuid, integer, text), horsegpt.haul_review_stats(uuid[]), horsegpt.haul_reviews_of(uuid), horsegpt.haul_review_drop(uuid),
  horsegpt.review_report_send(text, uuid, text, text), horsegpt.review_reports_open(), horsegpt.review_report_decide(text, uuid, boolean, text),
  horsegpt.stop_review_save(uuid, integer, text), horsegpt.stop_review_drop(uuid), horsegpt.stop_review_stats(uuid[]), horsegpt.stop_reviews_list(uuid), horsegpt.stop_fix_send(uuid, text, text), horsegpt.stop_fix_decide(uuid, boolean) to authenticated, service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('haul_requests', 'id', '{id}', 'listing_offer_order', 'haul_request', null, null, 'sent_by', 'created_by', true, true, 'A request on the hauling board, made a node when first looked up'),
  ('haul_request_horses', 'id', '{id}', 'herd_or_lot', 'haul_request_horse', null, null, null, 'belongs_to', true, true, 'A horse on a haul request, made a node when first looked up'),
  ('haul_reviews', 'id', '{id}', 'post_media_content', 'haul_review', null, null, 'by_user', 'posted_by', true, true, 'A review of a haul, made a node when first looked up'),
  ('stop_reviews', 'id', '{id}', 'post_media_content', 'stop_review', null, null, 'user_id', 'posted_by', true, true, 'A review of a travel stop, made a node when first looked up'),
  ('stop_saves', 'id', '{id}', 'place_venue', 'stop_save', null, null, 'user_id', 'belongs_to', true, true, 'A travel stop a member keeps, made a node when first looked up'),
  ('stop_fixes', 'id', '{id}', 'place_venue', 'stop_fix', null, null, 'sent_by', 'posted_by', true, true, 'A correction to a travel stop, made a node when first looked up'),
  ('review_reports', 'id', '{id}', 'post_media_content', 'review_report', null, null, 'reporter', 'posted_by', true, true, 'A review a member reported, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger haul_requests_node after delete on horsegpt.haul_requests for each row execute function core.sync_node_trigger();
create trigger haul_request_horses_node after delete on horsegpt.haul_request_horses for each row execute function core.sync_node_trigger();
create trigger haul_reviews_node after delete on horsegpt.haul_reviews for each row execute function core.sync_node_trigger();
create trigger stop_reviews_node after delete on horsegpt.stop_reviews for each row execute function core.sync_node_trigger();
create trigger stop_saves_node after delete on horsegpt.stop_saves for each row execute function core.sync_node_trigger();
create trigger stop_fixes_node after delete on horsegpt.stop_fixes for each row execute function core.sync_node_trigger();
create trigger review_reports_node after delete on horsegpt.review_reports for each row execute function core.sync_node_trigger();
