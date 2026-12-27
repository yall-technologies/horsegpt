-- Laser timers: an office pairs one, its start, split and finish times come in by web address with the timer's own key, and the finish saves the run the way the scorer does.
-- Run videos from a video partner, matched to entries by back number, and what the partner shares with us.
-- Additive. Undo: supabase/undo/UNDO_20261225180800_horsegpt_events_timers_clips.sql
create table if not exists horsegpt.event_timers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid references horsegpt.classes (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  arena text check (char_length(arena) <= 60),
  key_hash text not null unique,
  paired_by uuid references auth.users (id) on delete set null, -- the timer and its readings are the event's, so they stay; saving runs needs a new pairing
  last_seen_at timestamptz,
  last_problem text check (char_length(last_problem) <= 200),
  stopped_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists event_timers_event_idx on horsegpt.event_timers (event_id, created_at);
create index if not exists event_timers_class_idx on horsegpt.event_timers (class_id) where class_id is not null;
create index if not exists event_timers_by_idx on horsegpt.event_timers (paired_by) where paired_by is not null;
comment on table horsegpt.event_timers is 'Timers a show office paired. Only a fingerprint of the key is kept; the key itself is shown once.';

create table if not exists horsegpt.timer_reads (
  id uuid primary key default gen_random_uuid(),
  timer_id uuid not null references horsegpt.event_timers (id) on delete cascade,
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid references horsegpt.classes (id) on delete set null,
  entry_id uuid references horsegpt.entries (id) on delete set null,
  ref text not null check (char_length(ref) between 1 and 80),
  kind text not null check (kind in ('start', 'split', 'finish', 'reset')),
  split_no integer check (split_no between 1 and 20),
  seconds numeric check (seconds > 0),
  read_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (timer_id, ref)
);
create index if not exists timer_reads_class_idx on horsegpt.timer_reads (class_id, created_at desc) where class_id is not null;
create index if not exists timer_reads_entry_idx on horsegpt.timer_reads (entry_id, created_at) where entry_id is not null;
create index if not exists timer_reads_event_idx on horsegpt.timer_reads (event_id);
comment on table horsegpt.timer_reads is 'Every reading a paired timer sent, with the run it was matched to.';

create table if not exists horsegpt.video_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  site text check (site ~ '^https://[^ ]+$' and char_length(site) <= 300),
  share_percent numeric not null default 0 check (share_percent between 0 and 100),
  is_on boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists video_partners_name_idx on horsegpt.video_partners (lower(name));
comment on table horsegpt.video_partners is 'Companies that film runs at shows, and the part of each sale they share with us.';

create table if not exists horsegpt.video_partner_sales (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references horsegpt.video_partners (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  sales_cents bigint not null check (sales_cents >= 0),
  share_percent numeric not null,
  share_cents bigint not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (partner_id, month)
);
create index if not exists video_partner_sales_by_idx on horsegpt.video_partner_sales (created_by) where created_by is not null;
comment on table horsegpt.video_partner_sales is 'What a video partner sold in a month and our share at the percent of that day.';

create table if not exists horsegpt.run_clips (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  entry_id uuid not null references horsegpt.entries (id) on delete cascade,
  partner_id uuid references horsegpt.video_partners (id) on delete set null,
  url text not null check (url ~ '^https://[^ ]+$' and char_length(url) <= 500),
  price_cents bigint check (price_cents >= 0),
  opened integer not null default 0,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (entry_id, url)
);
create index if not exists run_clips_event_idx on horsegpt.run_clips (event_id);
create index if not exists run_clips_partner_idx on horsegpt.run_clips (partner_id) where partner_id is not null;
create index if not exists run_clips_by_idx on horsegpt.run_clips (added_by) where added_by is not null;
comment on table horsegpt.run_clips is 'A link to the video of one run. Only the rider who entered, the horse''s people and the show office see it.';

alter table horsegpt.event_timers enable row level security; alter table horsegpt.event_timers force row level security;
alter table horsegpt.timer_reads enable row level security; alter table horsegpt.timer_reads force row level security;
alter table horsegpt.video_partners enable row level security; alter table horsegpt.video_partners force row level security;
alter table horsegpt.video_partner_sales enable row level security; alter table horsegpt.video_partner_sales force row level security;
alter table horsegpt.run_clips enable row level security; alter table horsegpt.run_clips force row level security;
create policy event_timers_office on horsegpt.event_timers for select to authenticated using (horsegpt.can_run_event(event_id));
create policy timer_reads_office on horsegpt.timer_reads for select to authenticated using (horsegpt.can_run_event(event_id));
create policy video_partners_staff on horsegpt.video_partners for select to authenticated using ((select horsegpt.is_admin()));
create policy video_partner_sales_staff on horsegpt.video_partner_sales for select to authenticated using ((select horsegpt.is_admin()));
create policy run_clips_theirs on horsegpt.run_clips for select to authenticated using (
  horsegpt.can_staff_event(event_id) or exists (select 1 from horsegpt.entries n where n.id = entry_id)); -- entries' own rule decides whose entry it is
revoke all on horsegpt.event_timers, horsegpt.timer_reads, horsegpt.video_partners, horsegpt.video_partner_sales, horsegpt.run_clips from public, anon, authenticated;
grant select (id, event_id, class_id, name, arena, last_seen_at, last_problem, stopped_at, created_at) on horsegpt.event_timers to authenticated;
grant select on horsegpt.timer_reads, horsegpt.video_partners, horsegpt.video_partner_sales, horsegpt.run_clips to authenticated;
grant select, insert, update, delete on horsegpt.event_timers, horsegpt.timer_reads, horsegpt.video_partners, horsegpt.video_partner_sales, horsegpt.run_clips to service_role;

-- ---------- Timers ----------
create or replace function horsegpt.timer_pair(p_event uuid, p_name text, p_arena text, p_class uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_key text := 'hgt_' || encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_OFFICE_ONLY' using errcode = '42501'; end if;
  if not horsegpt.flag_on('event_timers') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  if p_class is not null and not exists (select 1 from horsegpt.classes c where c.id = p_class and c.event_id = p_event) then raise exception 'HG_BAD_CLASS' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.event_timers t where t.event_id = p_event and t.stopped_at is null) >= horsegpt.setting_int('event_timers_per_event') then
    raise exception 'HG_TOO_MANY: %', horsegpt.setting_int('event_timers_per_event') using errcode = '22023'; end if;
  insert into horsegpt.event_timers (event_id, class_id, name, arena, key_hash, paired_by)
  values (p_event, p_class, btrim(p_name), left(nullif(btrim(p_arena), ''), 60), encode(extensions.digest(v_key, 'sha256'), 'hex'), (select auth.uid()));
  return v_key;
end $$;

-- Which class the timer is timing now, or stop it for good.
create or replace function horsegpt.timer_set(p_timer uuid, p_class uuid, p_stop boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v_event uuid;
begin
  select t.event_id into v_event from horsegpt.event_timers t where t.id = p_timer and t.stopped_at is null;
  if v_event is null or not horsegpt.can_run_event(v_event) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_class is not null and not exists (select 1 from horsegpt.classes c where c.id = p_class and c.event_id = v_event) then raise exception 'HG_BAD_CLASS' using errcode = '22023'; end if;
  update horsegpt.event_timers set class_id = case when p_stop then class_id else p_class end, stopped_at = case when p_stop then now() end, last_problem = null where id = p_timer;
end $$;

-- The run on course: the first one in the draw without a result.
create or replace function horsegpt.class_up_now(p_class uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select n.id from horsegpt.entries n where n.class_id = p_class and n.status not in ('scratched', 'cancelled') and n.draw_position is not null
     and not exists (select 1 from horsegpt.results r where r.entry_id = n.id and r.status in ('unofficial', 'official', 'corrected')) order by n.draw_position limit 1;
$$;

-- A finish becomes the run's first result, in the name of the person who paired the timer, and only while that person still runs this office.
-- The same row and the same steps as office_save_run, which goes by who is signed in; a timer isn't signed in.
create or replace function horsegpt.timer_save_run(p_entry uuid, p_by uuid, p_seconds numeric, p_read uuid, p_device text)
returns void language plpgsql security definer set search_path = '' as $$
declare en horsegpt.entries%rowtype;
begin
  select * into en from horsegpt.entries where id = p_entry;
  if not exists (select 1 from horsegpt.accounts a where a.user_id = p_by and a.status = 'active') or not (
       exists (select 1 from horsegpt.events e where e.id = en.event_id and e.owner_id = p_by)
    or exists (select 1 from horsegpt.event_staff s where s.event_id = en.event_id and s.user_id = p_by and s.role in ('secretary', 'scorer'))
    or exists (select 1 from horsegpt.admins ad where ad.user_id = p_by)) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  insert into horsegpt.results (event_id, class_id, entry_id, data_source_id, back_number, run_order, horse_name, animal_id, registry_horse_id, rider_name, rider_profile_id,
    time_seconds, time_text, status, recorded_by, recorded_device, recorded_by_scorer, client_uuid)
  select en.event_id, en.class_id, en.id, e.data_source_id, en.back_number, en.draw_position, coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)), en.animal_id, en.registry_horse_id,
    coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)), en.rider_profile_id, p_seconds, p_seconds::text, 'unofficial', p_by, left(p_device, 80),
    exists (select 1 from horsegpt.event_staff s where s.event_id = en.event_id and s.user_id = p_by and s.role = 'scorer'), p_read
    from horsegpt.events e where e.id = en.event_id;
  update horsegpt.classes set status = 'running' where id = en.class_id and status in ('open', 'closed', 'drawn');
  update horsegpt.events set status = 'live' where id = en.event_id and status = 'published';
end $$;

-- A reading sent twice counts once. A start takes the run on course; splits and the finish belong to the run that started last.
create or replace function horsegpt.timer_take(p_key text, p_reads jsonb)
returns table (taken integer, saved integer, problem text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare t horsegpt.event_timers%rowtype; r record; v_open record; v_entry uuid; v_taken integer := 0; v_saved integer := 0; v_problem text; v_new uuid;
begin
  select * into t from horsegpt.event_timers x where x.key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex') and x.stopped_at is null for update;
  if not found or not horsegpt.flag_on('event_timers') then raise exception 'HG_NOT_ALLOWED: this timer is not paired' using errcode = '42501'; end if;
  if jsonb_typeof(p_reads) <> 'array' then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  if jsonb_array_length(p_reads) > horsegpt.setting_int('event_timer_reads_max') then raise exception 'HG_TOO_MANY: %', horsegpt.setting_int('event_timer_reads_max') using errcode = '22023'; end if;
  for r in select x.id ref, lower(x.kind) kind, x.split, x.seconds, x.at from jsonb_to_recordset(p_reads) x(id text, kind text, split integer, seconds numeric, at timestamptz) loop
    if r.kind is null or r.kind not in ('start', 'split', 'finish', 'reset') or char_length(coalesce(r.ref, '')) not between 1 and 80 or (r.kind in ('split', 'finish') and (r.seconds is null or r.seconds <= 0 or r.seconds > horsegpt.setting_int('event_timer_longest_seconds')))
       or (r.kind = 'split' and coalesce(r.split, 0) not between 1 and 20) then v_problem := 'A reading was left out: it had no id, no time, or a time that is too long.'; continue; end if;
    continue when exists (select 1 from horsegpt.timer_reads y where y.timer_id = t.id and y.ref = r.ref);
    if t.class_id is null then v_problem := 'Pick the class this timer is timing.'; end if;
    select y.entry_id, y.kind into v_open from horsegpt.timer_reads y where y.timer_id = t.id and y.class_id is not distinct from t.class_id and y.kind in ('start', 'finish', 'reset') order by y.created_at desc, y.id limit 1;
    v_entry := case when t.class_id is null then null when r.kind = 'reset' then v_open.entry_id when r.kind <> 'start' and v_open.kind = 'start' then v_open.entry_id else horsegpt.class_up_now(t.class_id) end;
    insert into horsegpt.timer_reads (timer_id, event_id, class_id, entry_id, ref, kind, split_no, seconds, read_at)
    values (t.id, t.event_id, t.class_id, v_entry, r.ref, r.kind, case when r.kind = 'split' then r.split end, case when r.kind in ('split', 'finish') then round(r.seconds, 3) end, r.at) returning id into v_new;
    v_taken := v_taken + 1;
    continue when r.kind <> 'finish';
    if v_entry is null then v_problem := coalesce(v_problem, 'A finish came in with no run on course. Draw the class first.'); continue; end if;
    continue when not horsegpt.flag_on('event_timer_saves') or exists (select 1 from horsegpt.results y where y.entry_id = v_entry and y.status in ('unofficial', 'official', 'corrected')); -- what a person saved stays
    begin
      perform horsegpt.timer_save_run(v_entry, t.paired_by, round(r.seconds, 3), v_new, 'timer: ' || t.name);
      v_saved := v_saved + 1;
    exception when others then v_problem := left('The time came in but the run was not saved: ' || sqlerrm, 200);
    end;
  end loop;
  update horsegpt.event_timers set last_seen_at = now(), last_problem = v_problem where id = t.id;
  return query select v_taken, v_saved, v_problem;
end $$;

-- What the live board and the scorer add from the timers: when the run on course started, and the splits of each run.
create or replace function horsegpt.class_splits(p_class uuid)
returns table (entry_id uuid, draw_position integer, kind text, split_no integer, seconds numeric, at timestamptz) language sql stable security definer set search_path = '' as $$
  with ok as (select c.id from horsegpt.classes c where c.id = p_class and horsegpt.can_view_event(c.event_id) and c.revoked_at is null and (c.show_on_horsegpt or horsegpt.can_staff_event(c.event_id))),
  begun as (select distinct on (y.entry_id) y.entry_id, y.kind, y.created_at, y.read_at from horsegpt.timer_reads y join ok on ok.id = y.class_id where y.entry_id is not null and y.kind in ('start', 'reset') order by y.entry_id, y.created_at desc)
  select n.id, n.draw_position, y.kind, y.split_no, y.seconds, coalesce(y.read_at, y.created_at)
    from horsegpt.timer_reads y join ok on ok.id = y.class_id join horsegpt.entries n on n.id = y.entry_id left join begun b on b.entry_id = y.entry_id
   where y.kind <> 'reset' and (b.entry_id is null or (b.kind = 'start' and y.created_at >= b.created_at)) order by n.draw_position, y.created_at limit 2000;
$$;

-- ---------- Run videos ----------
create or replace function horsegpt.run_clips_add(p_event uuid, p_partner uuid, p_rows jsonb)
returns table (added integer, missed text[]) language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0; v_missed text[] := '{}'; v_entry uuid;
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_OFFICE_ONLY' using errcode = '42501'; end if;
  if not horsegpt.flag_on('event_clips') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'HG_EMPTY' using errcode = '22023'; end if;
  if jsonb_array_length(p_rows) > horsegpt.setting_int('event_clips_max') then raise exception 'HG_TOO_MANY: %', horsegpt.setting_int('event_clips_max') using errcode = '22023'; end if;
  if p_partner is not null and not exists (select 1 from horsegpt.video_partners v where v.id = p_partner and v.is_on) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  for r in select btrim(x.back) back, x.class_id, x.url, x.price_cents from jsonb_to_recordset(p_rows) x(back text, class_id uuid, url text, price_cents bigint) loop
    -- a back number in several classes needs the class; guessing could show a run to the wrong person
    select case when count(*) = 1 then min(n.id::text)::uuid end into v_entry from horsegpt.entries n where n.event_id = p_event and n.back_number = r.back and (r.class_id is null or n.class_id = r.class_id) and n.status not in ('scratched', 'cancelled');
    if v_entry is null or r.url is null or r.url !~ '^https://[^ ]+$' then v_missed := v_missed || coalesce(r.back, '?'); continue; end if;
    insert into horsegpt.run_clips (event_id, entry_id, partner_id, url, price_cents, added_by) values (p_event, v_entry, p_partner, left(r.url, 500), r.price_cents, (select auth.uid()))
    on conflict (entry_id, url) do update set partner_id = excluded.partner_id, price_cents = excluded.price_cents;
    v_n := v_n + 1;
  end loop;
  return query select v_n, v_missed;
end $$;
create or replace function horsegpt.run_clip_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.run_clips c where c.id = p_id and horsegpt.can_run_event(c.event_id);
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
end $$;
-- The rider's and the office's list, with who filmed it.
create or replace function horsegpt.run_clips_list(p_event uuid default null)
returns table (id uuid, entry_id uuid, event_id uuid, url text, price_cents bigint, partner text, back_number text, horse_name text, class_name text, opened integer)
language sql stable security definer set search_path = '' as $$
  select c.id, c.entry_id, c.event_id, c.url, c.price_cents, v.name, n.back_number, n.horse_name, k.name, c.opened
    from horsegpt.run_clips c join horsegpt.entries n on n.id = c.entry_id join horsegpt.classes k on k.id = n.class_id left join horsegpt.video_partners v on v.id = c.partner_id
   where horsegpt.flag_on('event_clips') and (v.id is null or v.is_on) and (p_event is null or c.event_id = p_event)
     and (n.entrant_id = (select auth.uid()) or (n.rider_profile_id is not null and horsegpt.owns_profile(n.rider_profile_id)) or (n.animal_id is not null and horsegpt.can_edit_animal(n.animal_id)) or (p_event is not null and horsegpt.can_run_event(p_event)))
   order by c.created_at desc limit 1000;
$$;
create or replace function horsegpt.run_clip_opened(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_url text;
begin
  select l.url into v_url from horsegpt.run_clips_list((select c.event_id from horsegpt.run_clips c where c.id = p_id)) l where l.id = p_id;
  if v_url is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.run_clips set opened = opened + 1 where id = p_id;
  return v_url;
end $$;
create or replace function horsegpt.video_partners_on()
returns table (id uuid, name text) language sql stable security definer set search_path = '' as $$
  select v.id, v.name from horsegpt.video_partners v where v.is_on and horsegpt.is_member() order by v.name;
$$;
create or replace function horsegpt.admin_video_partner_save(p_id uuid, p_name text, p_site text, p_share numeric, p_on boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 80 or p_share is null or p_share not between 0 and 100 or coalesce(p_site, 'https://x') !~ '^https://[^ ]+$' then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  if p_id is null then insert into horsegpt.video_partners (name, site, share_percent, is_on) values (btrim(p_name), p_site, p_share, p_on) returning id into v_id;
  else update horsegpt.video_partners set name = btrim(p_name), site = p_site, share_percent = p_share, is_on = p_on where id = p_id returning id into v_id; end if;
  if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  return v_id;
end $$;
create or replace function horsegpt.admin_video_sales_save(p_partner uuid, p_month date, p_sales_cents bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_pct numeric; v_share bigint;
begin
  if not horsegpt.is_admin() then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  select v.share_percent into v_pct from horsegpt.video_partners v where v.id = p_partner;
  if v_pct is null or p_month is null or p_sales_cents is null or p_sales_cents < 0 then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  v_share := floor(p_sales_cents * v_pct / 100);
  insert into horsegpt.video_partner_sales (partner_id, month, sales_cents, share_percent, share_cents, created_by) values (p_partner, date_trunc('month', p_month)::date, p_sales_cents, v_pct, v_share, (select auth.uid()))
  on conflict (partner_id, month) do update set sales_cents = excluded.sales_cents, share_percent = excluded.share_percent, share_cents = excluded.share_cents, created_by = excluded.created_by;
  return v_share;
end $$;

revoke all on function horsegpt.timer_pair(uuid, text, text, uuid), horsegpt.timer_set(uuid, uuid, boolean), horsegpt.class_up_now(uuid), horsegpt.timer_save_run(uuid, uuid, numeric, uuid, text), horsegpt.timer_take(text, jsonb), horsegpt.class_splits(uuid), horsegpt.run_clips_add(uuid, uuid, jsonb),
  horsegpt.run_clip_drop(uuid), horsegpt.run_clips_list(uuid), horsegpt.run_clip_opened(uuid), horsegpt.video_partners_on(), horsegpt.admin_video_partner_save(uuid, text, text, numeric, boolean), horsegpt.admin_video_sales_save(uuid, date, bigint) from public, anon, authenticated;
grant execute on function horsegpt.timer_pair(uuid, text, text, uuid), horsegpt.timer_set(uuid, uuid, boolean), horsegpt.class_splits(uuid), horsegpt.run_clips_add(uuid, uuid, jsonb), horsegpt.run_clip_drop(uuid), horsegpt.run_clips_list(uuid),
  horsegpt.run_clip_opened(uuid), horsegpt.video_partners_on(), horsegpt.admin_video_partner_save(uuid, text, text, numeric, boolean), horsegpt.admin_video_sales_save(uuid, date, bigint) to authenticated;
grant execute on function horsegpt.timer_take(text, jsonb) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('event_timers', 'id', '{id}', 'device_sensor', 'event_timer', null, 'name', 'paired_by', 'belongs_to', true, true, 'A timer paired with an event, made a node when first looked up'),
  ('timer_reads', 'id', '{id}', 'entry_run_result', 'timer_read', null, null, null, 'belongs_to', true, true, 'A reading from a timer, made a node when first looked up'),
  ('video_partners', 'id', '{id}', 'organization', 'video_partner', null, 'name', null, 'belongs_to', true, true, 'A company that films runs, made a node when first looked up'),
  ('video_partner_sales', 'id', '{id}', 'financial_ledger_entry', 'video_partner_sale', null, null, null, 'belongs_to', true, true, 'A month of a video partner''s sales, made a node when first looked up'),
  ('run_clips', 'id', '{id}', 'post_media_content', 'run_clip', null, null, null, 'belongs_to', true, true, 'A link to the video of a run, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger event_timers_node after delete on horsegpt.event_timers for each row execute function core.sync_node_trigger();
create trigger timer_reads_node after delete on horsegpt.timer_reads for each row execute function core.sync_node_trigger();
create trigger video_partners_node after delete on horsegpt.video_partners for each row execute function core.sync_node_trigger();
create trigger video_partner_sales_node after delete on horsegpt.video_partner_sales for each row execute function core.sync_node_trigger();
create trigger run_clips_node after delete on horsegpt.run_clips for each row execute function core.sync_node_trigger();
