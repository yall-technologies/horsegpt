-- Doing it again next year: copy an event, class lists to start from, a points series with its own standings, and awards.
-- Additive. Undo: supabase/undo/UNDO_20261226203400_horsegpt_producer_season.sql

create table if not exists horsegpt.event_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  about text check (char_length(about) <= 300),
  classes jsonb not null default '[]'::jsonb check (jsonb_typeof(classes) = 'array'),
  active boolean not null default true,
  sort integer not null default 100,
  updated_at timestamptz not null default now()
);
comment on table horsegpt.event_templates is 'Class lists a producer can start an event from. Changed on the admin panel.';
create table if not exists horsegpt.event_series (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  about text check (char_length(about) <= 1000),
  points numeric[] not null default '{10,9,8,7,6,5,4,3,2,1}' check (cardinality(points) between 1 and 50),
  counts_for text not null default 'team' check (counts_for in ('rider', 'horse', 'team')),
  best_shows integer check (best_shows between 1 and 200),
  min_shows integer not null default 1 check (min_shows between 1 and 200),
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_series_owner_idx on horsegpt.event_series (owner_id);
comment on table horsegpt.event_series is 'A run of shows with points that add up. The producer sets the points.';
create table if not exists horsegpt.event_series_shows (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references horsegpt.event_series (id) on delete cascade,
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  times numeric not null default 1 check (times > 0 and times <= 10),
  unique (series_id, event_id)
);
create index if not exists event_series_shows_event_idx on horsegpt.event_series_shows (event_id);
comment on table horsegpt.event_series_shows is 'Which shows count in a series, and how much.';
create table if not exists horsegpt.event_awards (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references horsegpt.events (id) on delete cascade,
  series_id uuid references horsegpt.event_series (id) on delete cascade,
  result_id uuid references horsegpt.results (id) on delete set null,
  kind text not null check (char_length(btrim(kind)) between 2 and 60),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  winner_name text not null check (char_length(btrim(winner_name)) between 1 and 120),
  winner_horse text check (char_length(winner_horse) <= 120),
  sponsor_id uuid references horsegpt.event_sponsors (id) on delete set null,
  note text check (char_length(note) <= 500),
  sort integer not null default 100,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (num_nonnulls(event_id, series_id) = 1)
);
create index if not exists event_awards_event_idx on horsegpt.event_awards (event_id, sort) where event_id is not null;
create index if not exists event_awards_series_idx on horsegpt.event_awards (series_id, sort) where series_id is not null;
create index if not exists event_awards_result_idx on horsegpt.event_awards (result_id) where result_id is not null;
comment on table horsegpt.event_awards is 'Buckles, saddles, high points and year-end awards, and who won them.';

create or replace function horsegpt.series_mine(p_series uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_admin() or (horsegpt.is_member() and exists (select 1 from horsegpt.event_series s where s.id = p_series and s.owner_id = (select auth.uid())));
$$;
alter table horsegpt.event_templates enable row level security;
alter table horsegpt.event_templates force row level security;
alter table horsegpt.event_series enable row level security;
alter table horsegpt.event_series force row level security;
alter table horsegpt.event_series_shows enable row level security;
alter table horsegpt.event_series_shows force row level security;
alter table horsegpt.event_awards enable row level security;
alter table horsegpt.event_awards force row level security;
create policy event_templates_read on horsegpt.event_templates for select to authenticated using ((select horsegpt.is_member()));
create policy event_series_read on horsegpt.event_series for select to authenticated using (owner_id = (select auth.uid()) or (is_public and (select horsegpt.is_member()) and not horsegpt.blocked_by_me(owner_id)) or (select horsegpt.is_admin()));
create policy event_series_shows_read on horsegpt.event_series_shows for select to authenticated using ((select auth.uid()) is not null and exists (select 1 from horsegpt.event_series s where s.id = series_id));
create policy event_awards_read on horsegpt.event_awards for select to authenticated
  using ((select auth.uid()) is not null and ((event_id is not null and horsegpt.can_view_event(event_id)) or (series_id is not null and exists (select 1 from horsegpt.event_series s where s.id = series_id))) and (result_id is null or horsegpt.result_visible(result_id)) and not horsegpt.is_suppressed('rider_name', winner_name));
revoke all on horsegpt.event_templates, horsegpt.event_series, horsegpt.event_series_shows, horsegpt.event_awards from public, anon, authenticated;
grant select on horsegpt.event_templates, horsegpt.event_series, horsegpt.event_series_shows, horsegpt.event_awards to authenticated;
grant select, insert, update, delete on horsegpt.event_templates, horsegpt.event_series, horsegpt.event_series_shows, horsegpt.event_awards to service_role;

insert into horsegpt.event_templates (name, about, classes, sort)
select t.name, t.about, t.classes::jsonb, t.sort from (values
  ('4D barrel race', 'Open 4D, a youth class and a senior class, half-second splits.', '[{"name":"Open 4D","kind":"4d","discipline":"Barrel racing","division_count":4,"d_split":0.5,"rule":"nbha_4d"},{"name":"Youth","kind":"youth","discipline":"Barrel racing","division_count":2,"d_split":1,"max_age":18},{"name":"Senior","kind":"senior","discipline":"Barrel racing","division_count":2,"d_split":1,"min_age":50}]', 10),
  ('5D barrel race', 'Open 5D and a youth class.', '[{"name":"Open 5D","kind":"5d","discipline":"Barrel racing","division_count":5,"d_split":0.5,"rule":"nbha_5d"},{"name":"Youth","kind":"youth","discipline":"Barrel racing","division_count":3,"d_split":1,"max_age":18}]', 20),
  ('Futurity and derby', 'A futurity and a derby, and an open 4D on the side.', '[{"name":"Futurity","kind":"futurity","discipline":"Barrel racing","division_count":2,"d_split":0.5,"rule":"futurity_75"},{"name":"Derby","kind":"derby","discipline":"Barrel racing","division_count":2,"d_split":0.5,"rule":"futurity_75"},{"name":"Open 4D","kind":"4d","discipline":"Barrel racing","division_count":4,"d_split":0.5,"rule":"nbha_4d"}]', 30),
  ('Team roping jackpot', 'An open and a numbered roping.', '[{"name":"Open roping","kind":"roping","discipline":"Team roping","team_event":true,"division_count":1},{"name":"Handicap roping","kind":"roping","discipline":"Team roping","team_event":true,"division_count":1}]', 40),
  ('Rodeo', 'The usual rodeo events.', '[{"name":"Bareback","kind":"rodeo","discipline":"Bareback"},{"name":"Steer wrestling","kind":"rodeo","discipline":"Steer wrestling"},{"name":"Breakaway roping","kind":"rodeo","discipline":"Breakaway roping"},{"name":"Saddle bronc","kind":"rodeo","discipline":"Saddle bronc"},{"name":"Tie-down roping","kind":"rodeo","discipline":"Tie-down roping"},{"name":"Team roping","kind":"rodeo","discipline":"Team roping","team_event":true},{"name":"Barrel racing","kind":"rodeo","discipline":"Barrel racing"},{"name":"Bull riding","kind":"rodeo","discipline":"Bull riding"}]', 50),
  ('Judged horse show', 'Halter, showmanship, pleasure, ranch riding and trail, scored by judges.', '[{"name":"Halter","kind":"open","discipline":"Halter"},{"name":"Showmanship","kind":"open","discipline":"Showmanship"},{"name":"Western pleasure","kind":"open","discipline":"Western pleasure"},{"name":"Ranch riding","kind":"open","discipline":"Ranch riding"},{"name":"Trail","kind":"open","discipline":"Trail"}]', 60)) t(name, about, classes, sort)
 where not exists (select 1 from horsegpt.event_templates);

create or replace function horsegpt.event_template_save(p_id uuid, p jsonb, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id;
begin
  if not horsegpt.is_admin() then raise exception 'HG_NOT_ALLOWED: staff only' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'HG_REASON: say why' using errcode = '22023'; end if;
  if v_id is null then insert into horsegpt.event_templates (name) values (btrim(p ->> 'name')) returning id into v_id; end if;
  update horsegpt.event_templates t set name = coalesce(nullif(btrim(p ->> 'name'), ''), t.name), about = case when p ? 'about' then nullif(btrim(p ->> 'about'), '') else t.about end, classes = coalesce(p -> 'classes', t.classes),
    active = coalesce((p ->> 'active')::boolean, t.active), sort = coalesce((p ->> 'sort')::int, t.sort), updated_at = now() where t.id = v_id;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  perform horsegpt.audit_write('event_template_save', 'event_template', v_id::text, null, p, p_reason);
  return v_id;
end $$;

-- Add a template's classes to an event. Fees start at zero for the producer to fill in.
create or replace function horsegpt.event_use_template(p_event uuid, p_template uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  insert into horsegpt.classes (event_id, name, kind, discipline, division_count, d_split, team_event, min_age, max_age, sort, payout_rule_id, payout_by, show_on_horsegpt)
  select p_event, x.value ->> 'name', coalesce(x.value ->> 'kind', 'open'), x.value ->> 'discipline', coalesce((x.value ->> 'division_count')::int, 1), coalesce((x.value ->> 'd_split')::numeric, 0.5), coalesce((x.value ->> 'team_event')::boolean, false),
         (x.value ->> 'min_age')::int, (x.value ->> 'max_age')::int, (x.n * 10)::int, r.id, case when r.id is null then 'hand' else 'rule' end, true
    from horsegpt.event_templates t cross join lateral jsonb_array_elements(t.classes) with ordinality x(value, n) left join horsegpt.payout_rules r on r.key = x.value ->> 'rule' where t.id = p_template and t.active;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  return v_n;
end $$;

-- Copy an event to new dates as a draft: classes, rounds, price list, sponsors, staff and plan. No entries, results or money come along.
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
  insert into horsegpt.events (owner_id, producer_profile_id, name, slug, kind, disciplines, starts_on, ends_on, venue, city, state, address, lat, lng, timezone, entries_open_at, entries_close_at, terms_cover_publishing, show_public, about, contact, payment_link, enter_how, entry_terms, added_money_cents, venue_id)
  values ((select auth.uid()), case when e.owner_id = (select auth.uid()) then e.producer_profile_id end, v_name, v_slug, e.kind, e.disciplines, p_starts_on, e.ends_on + v_shift, e.venue, e.city, e.state, e.address, e.lat, e.lng, e.timezone, e.entries_open_at + make_interval(days => v_shift), e.entries_close_at + make_interval(days => v_shift),
    e.terms_cover_publishing, e.show_public, e.about, e.contact, e.payment_link, e.enter_how, e.entry_terms, e.added_money_cents, e.venue_id) returning id into v_id;
  with src as (select c.*, gen_random_uuid() new_id from horsegpt.classes c where c.event_id = p_event and coalesce(c.rides_as, '') <> 'short_go'),
  put as (
    insert into horsegpt.classes (id, event_id, name, discipline, kind, division_count, d_split, entry_fee_cents, office_fee_cents, added_money_cents, payback_pct, places_paid, go_rounds, sort, starts_at, team_event, max_horses_per_rider, show_on_horsegpt, let_ai_use, allow_export, entry_limit, min_age, max_age, needs_membership,
        payout_rule_id, payout_by, gaps, added_split, unfilled, rides_on, rides_as, parent_share_pct, round_no, draw_gap, pace_seconds, drag_every, drag_minutes, score_rule, judges)
    select s.new_id, v_id, s.name, s.discipline, s.kind, s.division_count, s.d_split, s.entry_fee_cents, s.office_fee_cents, s.added_money_cents, s.payback_pct, s.places_paid, s.go_rounds, s.sort, s.starts_at + make_interval(days => v_shift), s.team_event, s.max_horses_per_rider, s.show_on_horsegpt, s.let_ai_use, s.allow_export, s.entry_limit, s.min_age, s.max_age, s.needs_membership,
        s.payout_rule_id, s.payout_by, s.gaps, s.added_split, s.unfilled, (select p.new_id from src p where p.id = s.rides_on), s.rides_as, s.parent_share_pct, s.round_no, s.draw_gap, s.pace_seconds, s.drag_every, s.drag_minutes, s.score_rule, s.judges from src s returning id),
  pay as (insert into horsegpt.class_payees (class_id, payee_role, pct) select s.new_id, k.payee_role, k.pct from src s join horsegpt.class_payees k on k.class_id = s.id returning 1),
  days as (insert into horsegpt.event_schedule (event_id, class_id, starts_at, label, arena, sort) select v_id, s.new_id, d.starts_at + make_interval(days => v_shift), d.label, d.arena, d.sort from horsegpt.event_schedule d left join src s on s.id = d.class_id where d.event_id = p_event returning 1)
  select count(*) into v_shift from put;
  insert into horsegpt.event_extras (event_id, kind, label, price_cents, per_night, qty_available, sort) select v_id, x.kind, x.label, x.price_cents, x.per_night, x.qty_available, x.sort from horsegpt.event_extras x where x.event_id = p_event;
  insert into horsegpt.event_sponsors (event_id, name, website, logo_path, level, thanks_text, sort) select v_id, x.name, x.website, x.logo_path, x.level, x.thanks_text, x.sort from horsegpt.event_sponsors x where x.event_id = p_event;
  insert into horsegpt.event_staff (event_id, user_id, role, added_by) select v_id, x.user_id, x.role, (select auth.uid()) from horsegpt.event_staff x where x.event_id = p_event and x.user_id <> (select auth.uid()) on conflict do nothing;
  return v_id;
end $$;

create or replace function horsegpt.series_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id;
begin
  if not (horsegpt.is_producer() or horsegpt.is_admin()) then raise exception 'HG_NOT_PRODUCER' using errcode = '42501'; end if;
  if v_id is null then insert into horsegpt.event_series (name, best_shows) values (btrim(p ->> 'name'), horsegpt.setting_int('producer_series_best')) returning id into v_id;
  elsif not horsegpt.series_mine(v_id) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  update horsegpt.event_series s set name = coalesce(nullif(btrim(p ->> 'name'), ''), s.name), about = case when p ? 'about' then nullif(btrim(p ->> 'about'), '') else s.about end,
    points = case when p ? 'points' then array(select x::numeric from jsonb_array_elements_text(p -> 'points') x) else s.points end, counts_for = coalesce(p ->> 'counts_for', s.counts_for),
    best_shows = case when p ? 'best_shows' then (p ->> 'best_shows')::int else s.best_shows end, min_shows = coalesce((p ->> 'min_shows')::int, s.min_shows), is_public = coalesce((p ->> 'is_public')::boolean, s.is_public), updated_at = now() where s.id = v_id;
  return v_id;
end $$;
create or replace function horsegpt.series_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.event_series s where s.id = p_id and horsegpt.series_mine(p_id);
  if not found then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
end $$;
create or replace function horsegpt.series_show_set(p_series uuid, p_event uuid, p_times numeric)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.series_mine(p_series) or not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if coalesce(p_times, 0) = 0 then delete from horsegpt.event_series_shows x where x.series_id = p_series and x.event_id = p_event;
  else insert into horsegpt.event_series_shows (series_id, event_id, times) values (p_series, p_event, p_times) on conflict (series_id, event_id) do update set times = excluded.times; end if;
end $$;

-- Series standings: points for each place, the best shows counted, by class and division. Names hidden elsewhere are hidden here.
create or replace function horsegpt.series_standings(p_series uuid)
returns table (class_name text, division text, rank integer, who text, horse text, points numeric, shows integer, money_cents bigint, eligible boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare s horsegpt.event_series%rowtype;
begin
  select * into s from horsegpt.event_series x where x.id = p_series;
  if not found or not (horsegpt.series_mine(p_series) or (s.is_public and horsegpt.is_member())) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  return query
    with runs as (
      select lower(btrim(c.name)) ck, c.name cn, coalesce(r.division, '1D') dv, r.event_id ev, r.rider_name rn, r.horse_name hn, r.money_cents mc,
             case s.counts_for when 'rider' then horsegpt.entry_rider_key(r.rider_profile_id, r.rider_name, null) when 'horse' then horsegpt.entry_horse_key(r.animal_id, r.registry_horse_id, r.horse_name)
               else horsegpt.entry_rider_key(r.rider_profile_id, r.rider_name, null) || '|' || horsegpt.entry_horse_key(r.animal_id, r.registry_horse_id, r.horse_name) end wk,
             w.times * coalesce((select avg(coalesce(s.points[g], 0)) from generate_series(r.place, r.place + r.tie_count - 1) g), 0) pts
        from horsegpt.event_series_shows w join horsegpt.classes c on c.event_id = w.event_id join horsegpt.results r on r.class_id = c.id
       where w.series_id = p_series and r.status in ('official', 'corrected') and r.place is not null and horsegpt.result_visible(r.id)),
    best as (select ck, dv, wk, ev, max(cn) cn, max(rn) rn, max(hn) hn, sum(mc) mc, max(pts) pts, row_number() over (partition by ck, dv, wk order by max(pts) desc) k from runs where wk <> '' group by ck, dv, wk, ev),
    tot as (select ck, dv, wk, max(cn) cn, max(rn) rn, max(hn) hn, sum(mc)::bigint mc, sum(pts) filter (where s.best_shows is null or k <= s.best_shows) pts, count(*)::int n from best group by ck, dv, wk)
    select cn, dv, (rank() over (partition by ck, dv order by n >= s.min_shows desc, pts desc, mc desc))::int, case when s.counts_for = 'horse' then hn else rn end, case when s.counts_for = 'horse' then null else hn end, round(pts, 2), n, mc, n >= s.min_shows
      from tot order by cn, dv, 3, 4;
end $$;

create or replace function horsegpt.award_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; v_event uuid := nullif(p ->> 'event_id', '')::uuid; v_series uuid := nullif(p ->> 'series_id', '')::uuid; v_result uuid := nullif(p ->> 'result_id', '')::uuid; r record;
begin
  if v_id is not null then select a.event_id, a.series_id into v_event, v_series from horsegpt.event_awards a where a.id = v_id; end if;
  if not coalesce(horsegpt.can_run_event(v_event), false) and not coalesce(horsegpt.series_mine(v_series), false) or num_nonnulls(v_event, v_series) <> 1 then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if v_result is not null then
    select x.rider_name, x.horse_name into r from horsegpt.results x where x.id = v_result and horsegpt.can_run_event(x.event_id);
    if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  else select nullif(btrim(p ->> 'winner_name'), '') rider_name, nullif(btrim(p ->> 'winner_horse'), '') horse_name into r; end if;
  if v_id is null then
    insert into horsegpt.event_awards (event_id, series_id, result_id, kind, title, winner_name, winner_horse, sponsor_id, note) values (v_event, v_series, v_result, btrim(p ->> 'kind'), btrim(p ->> 'title'), coalesce(r.rider_name, r.horse_name), r.horse_name,
      (select z.id from horsegpt.event_sponsors z where z.id = nullif(p ->> 'sponsor_id', '')::uuid and z.event_id = v_event), nullif(btrim(p ->> 'note'), '')) returning id into v_id;
  else
    update horsegpt.event_awards a set kind = coalesce(nullif(btrim(p ->> 'kind'), ''), a.kind), title = coalesce(nullif(btrim(p ->> 'title'), ''), a.title), result_id = v_result, winner_name = coalesce(r.rider_name, r.horse_name, a.winner_name), winner_horse = r.horse_name, note = nullif(btrim(p ->> 'note'), '') where a.id = v_id;
  end if;
  return v_id;
end $$;
create or replace function horsegpt.award_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.event_awards a where a.id = p_id and (coalesce(horsegpt.can_run_event(a.event_id), false) or coalesce(horsegpt.series_mine(a.series_id), false));
  if not found then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
end $$;

revoke all on function horsegpt.series_mine(uuid), horsegpt.event_template_save(uuid, jsonb, text), horsegpt.event_use_template(uuid, uuid), horsegpt.event_copy(uuid, date, text), horsegpt.series_save(uuid, jsonb), horsegpt.series_drop(uuid), horsegpt.series_show_set(uuid, uuid, numeric), horsegpt.series_standings(uuid), horsegpt.award_save(uuid, jsonb), horsegpt.award_drop(uuid) from public, anon, authenticated;
grant execute on function horsegpt.series_mine(uuid), horsegpt.event_template_save(uuid, jsonb, text), horsegpt.event_use_template(uuid, uuid), horsegpt.event_copy(uuid, date, text), horsegpt.series_save(uuid, jsonb), horsegpt.series_drop(uuid), horsegpt.series_show_set(uuid, uuid, numeric), horsegpt.series_standings(uuid), horsegpt.award_save(uuid, jsonb), horsegpt.award_drop(uuid) to authenticated;
insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('event_templates', 'id', '{id}', 'event_show', 'event_template', null, 'name', null, 'belongs_to', false, true, 'A class list to start an event from, made a node when first looked up'),
  ('event_series', 'id', '{id}', 'event_show', 'event_series', null, 'name', 'owner_id', 'belongs_to', false, true, 'A run of shows with points, made a node when first looked up'),
  ('event_series_shows', 'id', '{id}', 'event_show', 'event_series_show', null, null, null, 'belongs_to', true, true, 'A show counting in a series, made a node when first looked up'),
  ('event_awards', 'id', '{id}', 'event_show', 'event_award', null, 'title', 'created_by', 'belongs_to', false, true, 'An award and who won it, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger event_templates_node after delete on horsegpt.event_templates for each row execute function core.sync_node_trigger();
create trigger event_series_node after delete on horsegpt.event_series for each row execute function core.sync_node_trigger();
create trigger event_series_shows_node after delete on horsegpt.event_series_shows for each row execute function core.sync_node_trigger();
create trigger event_awards_node after delete on horsegpt.event_awards for each row execute function core.sync_node_trigger();
