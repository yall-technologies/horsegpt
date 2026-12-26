-- Cattle and stock: hauls and hires for stock contractors, and stock sold through the Marketplace.
-- Additive. Undo: supabase/undo/UNDO_20261226070300_horsegpt_stock_jobs_sales.sql

create table if not exists horsegpt.stock_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  event_id uuid references horsegpt.events (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  place text check (char_length(place) <= 160),
  starts_on date not null,
  ends_on date not null,
  used_for text check (char_length(used_for) <= 60),
  head_wanted integer check (head_wanted between 1 and 10000),
  contact text check (char_length(contact) <= 200),
  notes text check (char_length(notes) <= 1000),
  status text not null default 'planned' check (status in ('planned', 'confirmed', 'out', 'back', 'cancelled')),
  calendar_event_id uuid references horsegpt.calendar_events (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index if not exists stock_jobs_owner_idx on horsegpt.stock_jobs (owner_id, starts_on desc);
create index if not exists stock_jobs_barn_idx on horsegpt.stock_jobs (barn_id, starts_on desc) where barn_id is not null;
create index if not exists stock_jobs_event_idx on horsegpt.stock_jobs (event_id) where event_id is not null;
create index if not exists stock_jobs_calendar_idx on horsegpt.stock_jobs (calendar_event_id) where calendar_event_id is not null;
comment on table horsegpt.stock_jobs is 'Stock going to an event or a hire: where, when, how many head and who to call.';

create table if not exists horsegpt.stock_job_bills (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references horsegpt.stock_jobs (id) on delete cascade,
  per_head_cents bigint check (per_head_cents between 0 and 100000000),
  per_run_cents bigint check (per_run_cents between 0 and 100000000),
  flat_cents bigint check (flat_cents between 0 and 10000000000),
  paid_on date,
  updated_at timestamptz not null default now()
);
comment on table horsegpt.stock_job_bills is 'What a stock job charges. Kept apart from the job so only people who may see money read it. It records a price, it takes no payment.';

create table if not exists horsegpt.stock_job_animals (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references horsegpt.stock_jobs (id) on delete cascade,
  stock_id uuid not null references horsegpt.stock_animals (id) on delete cascade,
  loaded_at timestamptz,
  back_at timestamptz,
  added_at timestamptz not null default now(),
  unique (job_id, stock_id)
);
create index if not exists stock_job_animals_stock_idx on horsegpt.stock_job_animals (stock_id);
comment on table horsegpt.stock_job_animals is 'Which animals go on a stock job, and when each was loaded and came back.';

create table if not exists horsegpt.stock_ads (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  stock_id uuid not null references horsegpt.stock_animals (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  was_status text,
  was_label text,
  was_on date,
  created_at timestamptz not null default now(),
  unique (listing_id, stock_id)
);
create index if not exists stock_ads_stock_idx on horsegpt.stock_ads (stock_id);
create index if not exists stock_ads_owner_idx on horsegpt.stock_ads (owner_id);
comment on table horsegpt.stock_ads is 'Which animals a Marketplace ad sells. When the ad is sold, those animals are marked sold. was_status, was_label and was_on: how each stood before, to put back if the sale falls through.';

alter table horsegpt.stock_use_log add column if not exists job_id uuid references horsegpt.stock_jobs (id) on delete set null;
create index if not exists stock_use_log_job_idx on horsegpt.stock_use_log (job_id) where job_id is not null;

alter table horsegpt.stock_jobs enable row level security;
alter table horsegpt.stock_jobs force row level security;
alter table horsegpt.stock_job_bills enable row level security;
alter table horsegpt.stock_job_bills force row level security;
alter table horsegpt.stock_job_animals enable row level security;
alter table horsegpt.stock_job_animals force row level security;
alter table horsegpt.stock_ads enable row level security;
alter table horsegpt.stock_ads force row level security;

create or replace function horsegpt.stock_job_can(p_job uuid, p_need text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.stock_jobs j where j.id = p_job and horsegpt.stock_right(j.owner_id, j.barn_id, p_need));
$$;
create policy stock_jobs_see on horsegpt.stock_jobs for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.stock_right(owner_id, barn_id, 'see'));
create policy stock_job_bills_see on horsegpt.stock_job_bills for select to authenticated using (horsegpt.stock_job_can(job_id, 'money'));
create policy stock_job_animals_see on horsegpt.stock_job_animals for select to authenticated using (horsegpt.stock_job_can(job_id, 'see'));
create policy stock_ads_see on horsegpt.stock_ads for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.stock_can(stock_id, 'see'));
revoke all on horsegpt.stock_jobs, horsegpt.stock_job_bills, horsegpt.stock_job_animals, horsegpt.stock_ads from public, anon, authenticated;
grant select on horsegpt.stock_jobs, horsegpt.stock_job_bills, horsegpt.stock_job_animals, horsegpt.stock_ads to authenticated;
grant select, insert, update, delete on horsegpt.stock_jobs, horsegpt.stock_job_bills, horsegpt.stock_job_animals, horsegpt.stock_ads to service_role;

-- Plans a job or saves changes. It keeps one line on the calendar; a cancelled job takes that line off.
create or replace function horsegpt.stock_job_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := p_id; v_owner uuid := v_me; v_barn uuid := nullif(p ->> 'barn_id', '')::uuid; v_event uuid := nullif(p ->> 'event_id', '')::uuid; j horsegpt.stock_jobs%rowtype; v_start date := (p ->> 'starts_on')::date;
  v_end date := coalesce(nullif(p ->> 'ends_on', '')::date, (p ->> 'starts_on')::date); v_name text := nullif(btrim(p ->> 'name'), ''); v_place text := nullif(btrim(p ->> 'place'), ''); v_cal uuid; v_tz text := coalesce(nullif(p ->> 'tz', ''), 'America/Chicago'); e record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('stock_jobs') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if v_event is not null then
    if not horsegpt.can_view_event(v_event) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    select x.name, x.starts_on, x.ends_on, concat_ws(', ', x.venue, x.city, x.state) spot into e from horsegpt.events x where x.id = v_event;
    v_name := coalesce(v_name, left(e.name, 160)); v_start := coalesce(v_start, e.starts_on); v_end := coalesce(nullif(p ->> 'ends_on', '')::date, e.ends_on, v_start); v_place := coalesce(v_place, nullif(left(e.spot, 160), ''));
  end if;
  if p_id is null then
    if v_barn is not null then
      if not horsegpt.barn_can(v_barn, 'edit') then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
      select f.owner_id into v_owner from horsegpt.profiles f where f.id = v_barn;
    end if;
    insert into horsegpt.stock_jobs (owner_id, barn_id, event_id, name, starts_on, ends_on) values (v_owner, v_barn, v_event, v_name, v_start, v_end) returning id into v_id;
  else
    select * into j from horsegpt.stock_jobs x where x.id = p_id for update;
    if not found or not horsegpt.stock_right(j.owner_id, j.barn_id, 'edit') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    if v_barn is distinct from j.barn_id and (j.owner_id <> v_me or (v_barn is not null and not horsegpt.barn_can(v_barn, 'team'))) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    v_owner := j.owner_id; v_cal := j.calendar_event_id;
  end if;
  update horsegpt.stock_jobs x set barn_id = v_barn, event_id = v_event, name = v_name, place = v_place, starts_on = v_start, ends_on = v_end, used_for = nullif(btrim(p ->> 'used_for'), ''),
         head_wanted = nullif(p ->> 'head_wanted', '')::integer, contact = nullif(btrim(p ->> 'contact'), ''), notes = nullif(btrim(p ->> 'notes'), ''), status = coalesce(nullif(p ->> 'status', ''), x.status), updated_at = now()
   where x.id = v_id returning * into j;
  if horsegpt.stock_right(v_owner, v_barn, 'money') and p ? 'bill' then
    insert into horsegpt.stock_job_bills (job_id, per_head_cents, per_run_cents, flat_cents, paid_on)
    values (v_id, nullif(p #>> '{bill,per_head_cents}', '')::bigint, nullif(p #>> '{bill,per_run_cents}', '')::bigint, nullif(p #>> '{bill,flat_cents}', '')::bigint, nullif(p #>> '{bill,paid_on}', '')::date)
    on conflict (job_id) do update set per_head_cents = excluded.per_head_cents, per_run_cents = excluded.per_run_cents, flat_cents = excluded.flat_cents, paid_on = excluded.paid_on, updated_at = now();
  end if;
  if v_cal is null and j.status not in ('cancelled', 'back') then
    insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, notes, starts_at, all_day, tz, source_table, source_id)
    values (v_me, case when horsegpt.barn_can(v_barn, 'edit') then v_barn end, 'barn', 'stock_job', left('Haul stock: ' || j.name, 200), j.place, v_start::timestamp at time zone v_tz, true, v_tz, 'stock_jobs', v_id) returning id into v_cal;
    update horsegpt.stock_jobs x set calendar_event_id = v_cal where x.id = v_id;
  else
    update horsegpt.calendar_events c set title = left('Haul stock: ' || j.name, 200), notes = j.place, starts_at = v_start::timestamp at time zone c.tz,
           status = case j.status when 'cancelled' then 'cancelled' when 'back' then 'done' else 'open' end where c.id = v_cal and c.source_table = 'stock_jobs';
  end if;
  return v_id;
end $$;

create or replace function horsegpt.stock_job_put(p_job uuid, p_ids uuid[], p_herd uuid, p_in boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_n integer; v_owner uuid;
begin
  select j.owner_id into v_owner from horsegpt.stock_jobs j where j.id = p_job;
  if not horsegpt.stock_job_can(p_job, 'edit') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_in then
    v_ids := horsegpt.stock_picked(p_ids, p_herd, 'edit');
    insert into horsegpt.stock_job_animals (job_id, stock_id) select p_job, s.id from horsegpt.stock_animals s where s.id = any (v_ids) and s.owner_id = v_owner on conflict (job_id, stock_id) do nothing;
  else delete from horsegpt.stock_job_animals a where a.job_id = p_job and a.stock_id = any (p_ids); end if;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Ticks animals on the trailer or back home. No names means all of them. When the last one is back, so is the job.
create or replace function horsegpt.stock_job_tick(p_job uuid, p_ids uuid[], p_what text, p_on boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer; v_all boolean := cardinality(coalesce(p_ids, '{}')) = 0; v_status text;
begin
  if not horsegpt.stock_job_can(p_job, 'log') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_what not in ('loaded', 'back') then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  update horsegpt.stock_job_animals a set
         loaded_at = case when p_what = 'loaded' then case when p_on then coalesce(a.loaded_at, now()) end when p_on then coalesce(a.loaded_at, now()) else a.loaded_at end,
         back_at = case when p_what = 'back' and p_on then coalesce(a.back_at, now()) when p_what = 'loaded' and p_on then a.back_at end
   where a.job_id = p_job and (v_all or a.stock_id = any (p_ids));
  get diagnostics v_n = row_count;
  select case when count(*) > 0 and count(*) = count(a.back_at) then 'back' when count(a.loaded_at) > 0 then 'out' else 'confirmed' end into v_status from horsegpt.stock_job_animals a where a.job_id = p_job;
  update horsegpt.stock_jobs j set status = v_status, updated_at = now() where j.id = p_job and j.status <> 'cancelled' and v_status <> j.status and not (j.status = 'planned' and v_status = 'confirmed');
  update horsegpt.calendar_events c set status = case when v_status = 'back' then 'done' else 'open' end from horsegpt.stock_jobs j where j.id = p_job and c.id = j.calendar_event_id and c.source_table = 'stock_jobs' and c.status <> 'cancelled';
  return v_n;
end $$;

-- Runs at a job: the animals named, or all of them that went.
create or replace function horsegpt.stock_job_use(p_job uuid, p_ids uuid[], p jsonb, p_ref uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare j horsegpt.stock_jobs%rowtype; v_ids uuid[]; v_n integer;
begin
  select * into j from horsegpt.stock_jobs x where x.id = p_job;
  if not found or not horsegpt.stock_job_can(p_job, 'log') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select array_agg(a.stock_id) into v_ids from horsegpt.stock_job_animals a where a.job_id = p_job and (cardinality(coalesce(p_ids, '{}')) = 0 or a.stock_id = any (p_ids));
  if v_ids is null then raise exception 'HG_NO_STOCK' using errcode = '22023'; end if;
  v_n := horsegpt.stock_use_add(v_ids, null, p || jsonb_build_object('event_id', case when j.event_id is not null and horsegpt.can_view_event(j.event_id) then j.event_id end, 'event_name', j.name), p_ref);
  update horsegpt.stock_use_log u set job_id = p_job where u.batch_id = p_ref and u.logged_by = (select auth.uid());
  return v_n;
end $$;
create or replace function horsegpt.stock_job_remove(p_job uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.stock_job_can(p_job, 'edit') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.calendar_events c set status = 'cancelled' from horsegpt.stock_jobs j where j.id = p_job and c.id = j.calendar_event_id and c.source_table = 'stock_jobs';
  delete from horsegpt.stock_jobs j where j.id = p_job;
end $$;

-- ---------- Sales ----------
-- Makes a Marketplace ad, saved as a draft for the owner to add photos and publish. An animal still inside a medicine's hold time needs p.sell_anyway.
create or replace function horsegpt.stock_ad_make(p_ids uuid[], p_herd uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_ids uuid[] := horsegpt.stock_picked(p_ids, p_herd, 'edit'); v_id uuid; v_n integer; v_hold integer; v_price bigint := nullif(p ->> 'price_cents', '')::bigint; v_open uuid;
begin
  if not horsegpt.flag_on('stock_to_market') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.stock_animals s where s.id = any (v_ids) and s.owner_id <> v_me) then raise exception 'HG_OWNER_SELLS' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.stock_animals s where s.id = any (v_ids) and s.status not in ('active', 'resting')) then raise exception 'HG_GONE' using errcode = '22023'; end if;
  select a.listing_id into v_open from horsegpt.stock_ads a join horsegpt.listings l on l.id = a.listing_id where a.stock_id = any (v_ids) and l.status in ('draft', 'active', 'pending') limit 1;
  if v_open is not null then raise exception 'HG_ALREADY_FOR_SALE' using errcode = '22023'; end if;
  select count(distinct c.stock_id)::integer into v_hold from horsegpt.stock_care c where c.stock_id = any (v_ids) and c.hold_until >= current_date;
  if v_hold > 0 and coalesce((p ->> 'sell_anyway')::boolean, false) is not true then raise exception 'HG_ON_HOLD: % animals', v_hold using errcode = '22023'; end if;
  v_n := cardinality(v_ids);
  insert into horsegpt.listings (seller_id, kind, status, title, description, price_cents, price_mode, city, state, details)
  values (v_me, 'equipment', 'draft', left(btrim(p ->> 'title'), 120), nullif(btrim(p ->> 'about'), ''), v_price, case when v_price is null then 'call' else 'fixed' end, nullif(btrim(p ->> 'city'), ''), nullif(btrim(p ->> 'state'), ''),
          jsonb_build_object('category', 'Cattle and other stock', 'stock_head', v_n)) returning id into v_id;
  insert into horsegpt.stock_ads (listing_id, stock_id, owner_id) select v_id, x, v_me from unnest(v_ids) x;
  update horsegpt.stock_animals s set for_sale = true where s.id = any (v_ids);
  return v_id;
end $$;

-- Follows the ad: sold marks the animals still here sold and splits the price between them. One that died or was sold on its own gets no share. Withdrawn or expired takes For sale off.
create or replace function horsegpt.stock_ad_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'sold' and old.status <> 'sold' then
    update horsegpt.stock_ads a set was_status = s.status, was_label = s.status_label, was_on = s.status_on from horsegpt.stock_animals s where a.listing_id = new.id and s.id = a.stock_id and s.status in ('active', 'resting');
    update horsegpt.stock_animals s set status = 'sold', status_label = null, status_on = current_date, for_sale = false from horsegpt.stock_ads a where a.listing_id = new.id and s.id = a.stock_id and s.status in ('active', 'resting');
    if new.price_cents > 0 then
      insert into horsegpt.stock_costs (stock_id, owner_id, listing_id, money_in, kind, cents, on_date, notes, batch_id)
      select x.stock_id, x.owner_id, new.id, true, 'Sale', new.price_cents / x.n + case when x.i <= new.price_cents % x.n then 1 else 0 end, current_date, left('Sold on the Marketplace: ' || new.title, 300), new.id
        from (select a.stock_id, a.owner_id, count(*) over () n, row_number() over (order by a.id) i from horsegpt.stock_ads a join horsegpt.stock_animals s on s.id = a.stock_id
               where a.listing_id = new.id and s.status = 'sold' and not exists (select 1 from horsegpt.stock_costs c where c.stock_id = s.id and c.money_in)) x
      on conflict (batch_id, stock_id) do nothing;
    end if;
  elsif new.status in ('withdrawn', 'expired') and old.status not in ('withdrawn', 'expired') then
    update horsegpt.stock_animals s set for_sale = false from horsegpt.stock_ads a where a.listing_id = new.id and s.id = a.stock_id;
  elsif new.status in ('draft', 'active', 'pending') and old.status not in ('draft', 'active', 'pending') then
    delete from horsegpt.stock_costs c where c.listing_id = new.id and c.money_in;
    update horsegpt.stock_animals s set status = a.was_status, status_label = a.was_label, status_on = a.was_on from horsegpt.stock_ads a where a.listing_id = new.id and s.id = a.stock_id and s.status = 'sold' and a.was_status is not null;
    update horsegpt.stock_animals s set for_sale = true from horsegpt.stock_ads a where a.listing_id = new.id and s.id = a.stock_id and s.status in ('active', 'resting');
  end if;
  return null;
end $$;
create trigger listings_stock_follow after update of status on horsegpt.listings for each row when (old.status is distinct from new.status) execute function horsegpt.stock_ad_follow();
-- An animal that is no longer sold keeps no sale money.
create or replace function horsegpt.stock_unsold()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.stock_costs c where c.stock_id = new.id and c.money_in;
  update horsegpt.stock_ads a set was_status = null, was_label = null, was_on = null where a.stock_id = new.id and a.was_status is not null;
  return null;
end $$;
create trigger stock_animals_unsold after update of status on horsegpt.stock_animals for each row when (old.status = 'sold' and new.status <> 'sold') execute function horsegpt.stock_unsold();
create or replace function horsegpt.stock_ad_gone()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.stock_animals s set for_sale = false where s.id = old.stock_id and s.for_sale;
  return null;
end $$;
create trigger stock_ads_gone after delete on horsegpt.stock_ads for each row execute function horsegpt.stock_ad_gone();

-- A sale made away from the app: what was paid, for one animal or a lot. A price given again takes the place of the old one; no price leaves it as it was.
create or replace function horsegpt.stock_sold(p_ids uuid[], p_on date, p_cents bigint, p_to text, p_ref uuid, p_label text default null, p_note text default null, p_anyway boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[] := horsegpt.stock_picked(p_ids, null, 'edit'); v_n integer;
begin
  v_n := horsegpt.stock_status_set(v_ids, 'sold', p_label, p_on, nullif(concat_ws('. ', 'To ' || nullif(btrim(p_to), ''), nullif(btrim(p_note), '')), ''), p_anyway);
  if coalesce(p_cents, 0) > 0 then
    if exists (select 1 from horsegpt.stock_animals s where s.id = any (v_ids) and not horsegpt.stock_right(s.owner_id, s.barn_id, 'money')) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    delete from horsegpt.stock_costs c where c.stock_id = any (v_ids) and c.money_in and c.batch_id <> p_ref;
    insert into horsegpt.stock_costs (stock_id, owner_id, money_in, kind, cents, on_date, notes, logged_by, batch_id)
    select s.id, s.owner_id, true, 'Sale', p_cents / v_n + case when row_number() over (order by s.tag, s.id) <= p_cents % v_n then 1 else 0 end, coalesce(p_on, current_date), nullif(btrim(p_to), ''), (select auth.uid()), p_ref
      from horsegpt.stock_animals s where s.id = any (v_ids) on conflict (batch_id, stock_id) do nothing;
  end if;
  return v_n;
end $$;

revoke all on function horsegpt.stock_job_can(uuid, text), horsegpt.stock_job_save(uuid, jsonb), horsegpt.stock_job_put(uuid, uuid[], uuid, boolean), horsegpt.stock_job_tick(uuid, uuid[], text, boolean),
  horsegpt.stock_job_use(uuid, uuid[], jsonb, uuid), horsegpt.stock_job_remove(uuid), horsegpt.stock_ad_make(uuid[], uuid, jsonb), horsegpt.stock_ad_follow(), horsegpt.stock_ad_gone(), horsegpt.stock_unsold(),
  horsegpt.stock_sold(uuid[], date, bigint, text, uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function horsegpt.stock_job_can(uuid, text), horsegpt.stock_job_save(uuid, jsonb), horsegpt.stock_job_put(uuid, uuid[], uuid, boolean), horsegpt.stock_job_tick(uuid, uuid[], text, boolean),
  horsegpt.stock_job_use(uuid, uuid[], jsonb, uuid), horsegpt.stock_job_remove(uuid), horsegpt.stock_ad_make(uuid[], uuid, jsonb), horsegpt.stock_sold(uuid[], date, bigint, text, uuid, text, text, boolean) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('stock_jobs', 'id', '{id}', 'task_schedule_trip', 'stock_job', null, null, 'owner_id', 'owned_by', true, true, 'Stock going to an event or hire, made a node when first looked up'),
  ('stock_job_bills', 'id', '{id}', 'document_artifact', 'stock_job_bill', null, null, null, 'belongs_to', true, true, 'What a stock job charges, made a node when first looked up'),
  ('stock_job_animals', 'id', '{id}', 'task_schedule_trip', 'stock_job_animal', null, null, null, 'belongs_to', true, true, 'An animal on a stock job, made a node when first looked up'),
  ('stock_ads', 'id', '{id}', 'listing_offer_order', 'stock_ad', null, null, 'owner_id', 'owned_by', true, true, 'An animal a Marketplace ad sells, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger stock_jobs_node after delete on horsegpt.stock_jobs for each row execute function core.sync_node_trigger();
create trigger stock_job_bills_node after delete on horsegpt.stock_job_bills for each row execute function core.sync_node_trigger();
create trigger stock_job_animals_node after delete on horsegpt.stock_job_animals for each row execute function core.sync_node_trigger();
create trigger stock_ads_node after delete on horsegpt.stock_ads for each row execute function core.sync_node_trigger();
