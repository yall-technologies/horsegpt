-- HorseGPT group E: race picks and handicapping, cattle and other stock, featured ads, business enquiries.
-- Sits on top of the backend migrations (needs horsegpt.is_member, is_admin, touch_updated_at, animals with
-- sale_status, results/events/classes, support_ticket_create). Schema horsegpt. Every table: row level security
-- on and forced, policies by auth.uid(), nothing for anon.
--
-- 1. Race picks: race_cards, race_entries, race_picks. HorseGPT doesn't take bets: picks are for fun and points only.
-- 2. Stock: stock_animals, stock_use_log, stock_health_notes. A separate table, not horsegpt.animals: animals.species
--    only allows horse/donkey/mule/other, its sex values are horse words, and every horse list (my_horses(), the care
--    screens) reads animals without a species filter, so steers would show up as horses there.
-- 3. Featured ads: featured_kinds (which listing tables can be featured, and the price) and featured_placements
--    (kind, item id, featured_until). Paid by Stripe Checkout in TEST mode. Expiry: featured_until > now().
-- 4. Business enquiries ("HorseGPT for your business"), copied into support tickets.
--
-- UNDO:
--   drop function if exists horsegpt.race_card_picks(uuid), horsegpt.race_leaderboard_rows(int), horsegpt.race_entry_form(uuid),
--     horsegpt.race_card_results(uuid, jsonb), horsegpt.featured_start(text, uuid, int), horsegpt.featured_set_session(uuid, text),
--     horsegpt.featured_confirm(uuid, text), horsegpt.featured_active(text), horsegpt.featured_listings(text),
--     horsegpt.featured_expire(), horsegpt.featured_item_title(text, uuid, boolean), horsegpt.business_enquiry_create(text, text, text[], text, text),
--     horsegpt.race_pick_check(), horsegpt.stock_child_check(), horsegpt.member_initials(uuid);
--   drop table if exists horsegpt.business_enquiries, horsegpt.featured_placements, horsegpt.featured_kinds,
--     horsegpt.stock_health_notes, horsegpt.stock_use_log, horsegpt.stock_animals,
--     horsegpt.race_picks, horsegpt.race_entries, horsegpt.race_cards;

-- ===========================================================================
-- 1. RACE PICKS AND HANDICAPPING
-- ===========================================================================
create table horsegpt.race_cards (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  track text not null check (char_length(btrim(track)) between 2 and 80),
  race_date date not null,
  race_no int not null check (race_no between 1 and 30),
  distance text check (distance is null or char_length(distance) <= 30),
  surface text not null default 'dirt' check (surface in ('dirt', 'turf', 'synthetic', 'other')),
  race_type text check (race_type is null or char_length(race_type) <= 60),
  status text not null default 'open' check (status in ('open', 'closed', 'official')),
  results_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index race_cards_unique_idx on horsegpt.race_cards (lower(btrim(track)), race_date, race_no);
create index race_cards_date_idx on horsegpt.race_cards (race_date desc);
create index race_cards_created_by_idx on horsegpt.race_cards (created_by);
create trigger race_cards_touch before update on horsegpt.race_cards for each row execute function horsegpt.touch_updated_at();

create table horsegpt.race_entries (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references horsegpt.race_cards (id) on delete cascade,
  program_no text not null check (program_no ~ '^[0-9]{1,2}[A-Z]?$'),
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 120),
  jockey text check (jockey is null or char_length(jockey) <= 80),
  trainer text check (trainer is null or char_length(trainer) <= 80),
  morning_line text check (morning_line is null or morning_line ~ '^[0-9]{1,3}(-[0-9]{1,2}|/[0-9]{1,2})?$'),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  scratched boolean not null default false,
  finish_pos int check (finish_pos is null or finish_pos between 1 and 30),
  created_at timestamptz not null default now(),
  unique (card_id, program_no)
);
create index race_entries_animal_idx on horsegpt.race_entries (animal_id);
create index race_entries_name_idx on horsegpt.race_entries (lower(horse_name));

create table horsegpt.race_picks (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references horsegpt.race_cards (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  win_entry uuid references horsegpt.race_entries (id) on delete set null,
  place_entry uuid references horsegpt.race_entries (id) on delete set null,
  show_entry uuid references horsegpt.race_entries (id) on delete set null,
  exacta_first uuid references horsegpt.race_entries (id) on delete set null,
  exacta_second uuid references horsegpt.race_entries (id) on delete set null,
  note text check (note is null or char_length(note) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (card_id, user_id),
  constraint race_picks_something check (coalesce(win_entry, place_entry, show_entry, exacta_first) is not null),
  constraint race_picks_exacta check ((exacta_first is null) = (exacta_second is null) and (exacta_first is null or exacta_first <> exacta_second))
);
create index race_picks_user_idx on horsegpt.race_picks (user_id);
create index race_picks_win_idx on horsegpt.race_picks (win_entry);
create index race_picks_place_idx on horsegpt.race_picks (place_entry);
create index race_picks_show_idx on horsegpt.race_picks (show_entry);
create index race_picks_ex1_idx on horsegpt.race_picks (exacta_first);
create index race_picks_ex2_idx on horsegpt.race_picks (exacta_second);
create trigger race_picks_touch before update on horsegpt.race_picks for each row execute function horsegpt.touch_updated_at();

-- Every horse in a pick must be on that race's card.
create or replace function horsegpt.race_pick_check()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from unnest(array[new.win_entry, new.place_entry, new.show_entry, new.exacta_first, new.exacta_second]) e(id)
    where e.id is not null and not exists (select 1 from horsegpt.race_entries r where r.id = e.id and r.card_id = new.card_id)
  ) then
    raise exception 'HG_PICK_ENTRY: every pick must be a horse in this race' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger race_picks_check before insert or update on horsegpt.race_picks for each row execute function horsegpt.race_pick_check();

alter table horsegpt.race_cards enable row level security;
alter table horsegpt.race_cards force row level security;
alter table horsegpt.race_entries enable row level security;
alter table horsegpt.race_entries force row level security;
alter table horsegpt.race_picks enable row level security;
alter table horsegpt.race_picks force row level security;

-- Cards and entries: every member reads; the member who added the card (or an admin) changes it.
create policy race_cards_select on horsegpt.race_cards for select to authenticated using (horsegpt.is_member());
create policy race_cards_insert on horsegpt.race_cards for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.is_member());
create policy race_cards_update on horsegpt.race_cards for update to authenticated
  using (created_by = (select auth.uid()) or horsegpt.is_admin())
  with check (created_by = (select auth.uid()) or horsegpt.is_admin());
create policy race_cards_delete on horsegpt.race_cards for delete to authenticated
  using (created_by = (select auth.uid()) or horsegpt.is_admin());

create policy race_entries_select on horsegpt.race_entries for select to authenticated using (horsegpt.is_member());
create policy race_entries_write on horsegpt.race_entries for insert to authenticated
  with check (exists (select 1 from horsegpt.race_cards c where c.id = card_id
                      and (c.created_by = (select auth.uid()) or horsegpt.is_admin())));
create policy race_entries_update on horsegpt.race_entries for update to authenticated
  using (exists (select 1 from horsegpt.race_cards c where c.id = card_id and (c.created_by = (select auth.uid()) or horsegpt.is_admin())))
  with check (exists (select 1 from horsegpt.race_cards c where c.id = card_id and (c.created_by = (select auth.uid()) or horsegpt.is_admin())));
create policy race_entries_delete on horsegpt.race_entries for delete to authenticated
  using (exists (select 1 from horsegpt.race_cards c where c.id = card_id and c.status = 'open'
                 and (c.created_by = (select auth.uid()) or horsegpt.is_admin())));

-- Picks: members read everyone's (it's a picks board); you write only your own, and only while the race is open.
create policy race_picks_select on horsegpt.race_picks for select to authenticated using (horsegpt.is_member());
create policy race_picks_insert on horsegpt.race_picks for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
              and exists (select 1 from horsegpt.race_cards c where c.id = card_id and c.status = 'open'));
create policy race_picks_update on horsegpt.race_picks for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from horsegpt.race_cards c where c.id = card_id and c.status = 'open'));
create policy race_picks_delete on horsegpt.race_picks for delete to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from horsegpt.race_cards c where c.id = card_id and c.status = 'open'));

-- A member's initials and member number for the picks board (never full names: riders under 18 use HorseGPT).
create or replace function horsegpt.member_initials(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select upper(left(btrim(a.first_name), 1)) || '. ' || upper(left(btrim(a.last_name), 1)) || '. · #' || a.member_no
  from horsegpt.accounts a where a.user_id = p_user and horsegpt.is_member();
$$;

-- Everyone's picks on one race, with initials.
create or replace function horsegpt.race_card_picks(p_card uuid)
returns table (id uuid, user_id uuid, who text, is_me boolean, win_entry uuid, place_entry uuid, show_entry uuid,
               exacta_first uuid, exacta_second uuid, note text, updated_at timestamptz)
language sql stable set search_path = '' as $$
  select p.id, p.user_id, horsegpt.member_initials(p.user_id), p.user_id = (select auth.uid()), p.win_entry, p.place_entry,
         p.show_entry, p.exacta_first, p.exacta_second, p.note, p.updated_at
  from horsegpt.race_picks p where p.card_id = p_card
  order by (p.user_id = (select auth.uid())) desc, p.updated_at desc
  limit 500;
$$;

-- Picks on official races since a date, with the finish order, for the leaderboard (scored in lib/race-picks.ts).
create or replace function horsegpt.race_leaderboard_rows(p_days int default 90)
returns table (card_id uuid, user_id uuid, who text, is_me boolean, win_entry uuid, place_entry uuid, show_entry uuid,
               exacta_first uuid, exacta_second uuid, finish jsonb)
language sql stable set search_path = '' as $$
  select p.card_id, p.user_id, horsegpt.member_initials(p.user_id), p.user_id = (select auth.uid()),
         p.win_entry, p.place_entry, p.show_entry, p.exacta_first, p.exacta_second,
         (select coalesce(jsonb_object_agg(e.id::text, e.finish_pos), '{}'::jsonb)
            from horsegpt.race_entries e where e.card_id = c.id and e.finish_pos is not null)
  from horsegpt.race_picks p join horsegpt.race_cards c on c.id = p.card_id
  where c.status = 'official' and c.race_date >= current_date - greatest(1, least(coalesce(p_days, 90), 3650))
  limit 20000;
$$;

-- Enter the finish (entry id -> place) and make the race official. Card owner or admin only.
create or replace function horsegpt.race_card_results(p_card uuid, p_finish jsonb)
returns void language plpgsql volatile set search_path = '' as $$
declare k text; v int; n int := 0;
begin
  if not exists (select 1 from horsegpt.race_cards c where c.id = p_card and (c.created_by = (select auth.uid()) or horsegpt.is_admin())) then
    raise exception 'HG_NOT_YOURS: only the member who added this race can enter results' using errcode = '42501';
  end if;
  update horsegpt.race_entries set finish_pos = null where card_id = p_card;
  for k, v in select key, (value #>> '{}')::int from jsonb_each(coalesce(p_finish, '{}'::jsonb)) loop
    update horsegpt.race_entries set finish_pos = v where id = k::uuid and card_id = p_card and not scratched;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'HG_NO_FINISH: enter at least the winner' using errcode = '22023'; end if;
  update horsegpt.race_cards set status = 'official', results_at = now() where id = p_card;
end $$;

-- Handicapping helper: each entry's last results from our own results tables, matched by the linked horse
-- or the same name. Runs as the member, so the results rules (who may see what) still apply.
create or replace function horsegpt.race_entry_form(p_card uuid)
returns table (entry_id uuid, event_name text, event_date date, class_name text, place int, time_text text, money_cents bigint)
language sql stable set search_path = '' as $$
  select e.id, ev.name, ev.starts_on, cl.name, r.place, r.time_text, r.money_cents
  from horsegpt.race_entries e
  cross join lateral (
    select r.* from horsegpt.results r
    where r.status in ('official', 'corrected', 'unofficial')
      and ((e.animal_id is not null and r.animal_id = e.animal_id)
           or lower(btrim(r.horse_name)) = lower(btrim(e.horse_name)))
    order by r.as_of desc, r.created_at desc limit 5
  ) r
  join horsegpt.events ev on ev.id = r.event_id
  join horsegpt.classes cl on cl.id = r.class_id
  where e.card_id = p_card
  order by e.program_no, ev.starts_on desc;
$$;

-- ===========================================================================
-- 2. CATTLE AND OTHER STOCK
-- ===========================================================================
create table horsegpt.stock_animals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tag text not null check (char_length(btrim(tag)) between 1 and 30),
  kind text not null default 'cattle' check (kind in ('cattle', 'goat', 'sheep', 'other')),
  use_for text check (use_for is null or use_for in ('roping', 'team_roping', 'tie_down', 'breakaway', 'steer_wrestling',
    'cutting', 'penning', 'sorting', 'goat_tying', 'breeding', 'other')),
  sex text check (sex is null or sex in ('steer', 'heifer', 'cow', 'bull', 'wether', 'doe', 'buck', 'ewe', 'ram', 'other')),
  born_on date check (born_on is null or born_on between date '1990-01-01' and date '2100-01-01'),
  color text check (color is null or char_length(color) <= 40),
  weight_lb int check (weight_lb is null or weight_lb between 1 and 4000),
  notes text check (notes is null or char_length(notes) <= 2000),
  max_runs_per_day int not null default 8 check (max_runs_per_day between 1 and 100),
  status text not null default 'active' check (status in ('active', 'resting', 'sold', 'retired', 'died')),
  status_on date,
  for_sale boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index stock_animals_tag_idx on horsegpt.stock_animals (owner_id, lower(btrim(tag)));
create index stock_animals_sale_idx on horsegpt.stock_animals (for_sale) where for_sale;
create trigger stock_animals_touch before update on horsegpt.stock_animals for each row execute function horsegpt.touch_updated_at();

create table horsegpt.stock_use_log (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references horsegpt.stock_animals (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  used_on date not null,
  runs int not null default 1 check (runs between 1 and 200),
  what text check (what is null or char_length(what) <= 80),
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now()
);
create index stock_use_log_stock_idx on horsegpt.stock_use_log (stock_id, used_on desc);
create index stock_use_log_owner_idx on horsegpt.stock_use_log (owner_id);

create table horsegpt.stock_health_notes (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references horsegpt.stock_animals (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  noted_on date not null,
  note text not null check (char_length(btrim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index stock_health_notes_stock_idx on horsegpt.stock_health_notes (stock_id, noted_on desc);
create index stock_health_notes_owner_idx on horsegpt.stock_health_notes (owner_id);

alter table horsegpt.stock_animals enable row level security;
alter table horsegpt.stock_animals force row level security;
alter table horsegpt.stock_use_log enable row level security;
alter table horsegpt.stock_use_log force row level security;
alter table horsegpt.stock_health_notes enable row level security;
alter table horsegpt.stock_health_notes force row level security;

-- Your stock is yours alone. (Stock marked for sale shows to members only through featured_listings().)
create policy stock_animals_select on horsegpt.stock_animals for select to authenticated using (owner_id = (select auth.uid()));
create policy stock_animals_insert on horsegpt.stock_animals for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy stock_animals_update on horsegpt.stock_animals for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy stock_animals_delete on horsegpt.stock_animals for delete to authenticated using (owner_id = (select auth.uid()));

create policy stock_use_select on horsegpt.stock_use_log for select to authenticated using (owner_id = (select auth.uid()));
create policy stock_use_insert on horsegpt.stock_use_log for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from horsegpt.stock_animals s where s.id = stock_id and s.owner_id = (select auth.uid())));
create policy stock_use_update on horsegpt.stock_use_log for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and exists (select 1 from horsegpt.stock_animals s where s.id = stock_id and s.owner_id = (select auth.uid())));
create policy stock_use_delete on horsegpt.stock_use_log for delete to authenticated using (owner_id = (select auth.uid()));

create policy stock_health_select on horsegpt.stock_health_notes for select to authenticated using (owner_id = (select auth.uid()));
create policy stock_health_insert on horsegpt.stock_health_notes for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from horsegpt.stock_animals s where s.id = stock_id and s.owner_id = (select auth.uid())));
create policy stock_health_update on horsegpt.stock_health_notes for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and exists (select 1 from horsegpt.stock_animals s where s.id = stock_id and s.owner_id = (select auth.uid())));
create policy stock_health_delete on horsegpt.stock_health_notes for delete to authenticated using (owner_id = (select auth.uid()));

-- ===========================================================================
-- 3. FEATURED ADS (paid placement, Stripe TEST mode)
-- ===========================================================================
-- Which listings can be featured. Other listing types (jobs, rescue, auctions) add one row here naming their table,
-- its owner column and its title column; featured_start() then checks ownership in that table.
-- where_sql is a fixed filter from this migration (never from members) that says which rows are listings.
create table horsegpt.featured_kinds (
  kind text primary key check (kind ~ '^[a-z_]{2,30}$'),
  label text not null check (char_length(label) between 2 and 60),
  table_name text not null check (table_name ~ '^[a-z_]{2,60}$'),
  owner_column text not null default 'owner_id' check (owner_column ~ '^[a-z_]{2,60}$'),
  title_column text not null default 'name' check (char_length(title_column) <= 120), -- a column or short expression; set only by migrations
  where_sql text not null default 'true' check (char_length(where_sql) <= 300),
  price_7_cents int not null check (price_7_cents between 50 and 100000),
  price_30_cents int not null check (price_30_cents between 50 and 100000),
  active boolean not null default true
);
insert into horsegpt.featured_kinds (kind, label, table_name, owner_column, title_column, where_sql, price_7_cents, price_30_cents) values
  ('horse_sale', 'Horse for sale or lease', 'animals', 'owner_id', 'coalesce(barn_name, name)',
   $w$sale_status in ('for_sale', 'for_lease') and hidden_at is null and visibility = 'members'$w$, 500, 1500),
  ('stock_sale', 'Cattle or stock for sale', 'stock_animals', 'owner_id', 'tag', $w$for_sale and status in ('active', 'resting')$w$, 500, 1500);

create table horsegpt.featured_placements (
  id uuid primary key default gen_random_uuid(),
  kind text not null references horsegpt.featured_kinds (kind) on update cascade,
  item_id uuid not null,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  days int not null check (days in (7, 30)),
  amount_cents int not null check (amount_cents > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled', 'expired')),
  stripe_session_id text unique check (stripe_session_id is null or stripe_session_id ~ '^cs_test_[A-Za-z0-9]{6,200}$'),
  paid_at timestamptz,
  featured_from timestamptz,
  featured_until timestamptz,
  created_at timestamptz not null default now(),
  constraint featured_paid_dates check (status not in ('paid', 'expired') or (featured_from is not null and featured_until > featured_from))
);
create index featured_placements_item_idx on horsegpt.featured_placements (kind, item_id, featured_until desc);
create index featured_placements_owner_idx on horsegpt.featured_placements (owner_id, created_at desc);
create index featured_placements_active_idx on horsegpt.featured_placements (featured_until) where status = 'paid';

alter table horsegpt.featured_kinds enable row level security;
alter table horsegpt.featured_kinds force row level security;
alter table horsegpt.featured_placements enable row level security;
alter table horsegpt.featured_placements force row level security;
create policy featured_kinds_select on horsegpt.featured_kinds for select to authenticated using (horsegpt.is_member());
create policy featured_kinds_admin on horsegpt.featured_kinds for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
-- Placements: you see your own (admins see all). Writes only through the functions below.
create policy featured_placements_select on horsegpt.featured_placements for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());

-- The listing's title if the item is a listing of that kind (and, when p_mine, owned by the signed-in member).
create or replace function horsegpt.featured_item_title(p_kind text, p_item uuid, p_mine boolean)
returns text language plpgsql stable security definer set search_path = '' as $$
declare k horsegpt.featured_kinds%rowtype; v text;
begin
  select * into k from horsegpt.featured_kinds f where f.kind = p_kind and f.active;
  if k.kind is null or to_regclass('horsegpt.' || k.table_name) is null then return null; end if;
  execute format('select (%s)::text from horsegpt.%I where id = $1 and (%s) and (not $3 or %I = $2)',
                 k.title_column, k.table_name, k.where_sql, k.owner_column)
    into v using p_item, (select auth.uid()), p_mine;
  return v;
end $$;

-- Start paying to feature one of your listings: makes a pending placement with the price from featured_kinds.
create or replace function horsegpt.featured_start(p_kind text, p_item uuid, p_days int)
returns table (id uuid, title text, amount_cents int, days int)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_title text; v_amount int; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_days not in (7, 30) then raise exception 'HG_DAYS: pick 7 or 30 days' using errcode = '22023'; end if;
  v_title := horsegpt.featured_item_title(p_kind, p_item, true);
  if v_title is null then raise exception 'HG_NOT_YOURS: that listing is not yours or is not for sale' using errcode = '42501'; end if;
  select case when p_days = 7 then f.price_7_cents else f.price_30_cents end into v_amount from horsegpt.featured_kinds f where f.kind = p_kind;
  if (select count(*) from horsegpt.featured_placements f where f.owner_id = (select auth.uid()) and f.status = 'pending'
        and f.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_LIMIT: too many unfinished payments today' using errcode = '54000';
  end if;
  insert into horsegpt.featured_placements (kind, item_id, owner_id, title, days, amount_cents)
  values (p_kind, p_item, (select auth.uid()), left(v_title, 160), p_days, v_amount)
  returning featured_placements.id into v_id;
  return query select f.id, f.title, f.amount_cents, f.days from horsegpt.featured_placements f where f.id = v_id;
end $$;

-- Remember the Stripe Checkout session made for your pending placement.
create or replace function horsegpt.featured_set_session(p_id uuid, p_session text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.featured_placements set stripe_session_id = p_session
   where id = p_id and owner_id = (select auth.uid()) and status = 'pending' and stripe_session_id is null;
  if not found then raise exception 'HG_NOT_PENDING: that payment is not waiting' using errcode = '22023'; end if;
end $$;

-- Mark your placement paid. The app calls this only after it has read the session back from Stripe (test mode)
-- and seen payment_status = 'paid' for this placement. A second paid placement on the same listing adds its days on.
create or replace function horsegpt.featured_confirm(p_id uuid, p_session text)
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare p horsegpt.featured_placements%rowtype; v_from timestamptz;
begin
  select * into p from horsegpt.featured_placements f
   where f.id = p_id and f.owner_id = (select auth.uid()) for update;
  if p.id is null then raise exception 'HG_NOT_YOURS: no such payment' using errcode = '42501'; end if;
  if p.status = 'paid' then return p.featured_until; end if;
  if p.status <> 'pending' or p.stripe_session_id is distinct from p_session then
    raise exception 'HG_NOT_PENDING: that payment does not match' using errcode = '22023';
  end if;
  select greatest(now(), coalesce(max(f.featured_until), now())) into v_from from horsegpt.featured_placements f
   where f.kind = p.kind and f.item_id = p.item_id and f.status = 'paid' and f.featured_until > now();
  update horsegpt.featured_placements set status = 'paid', paid_at = now(), featured_from = v_from,
         featured_until = v_from + make_interval(days => p.days)
   where id = p.id;
  return v_from + make_interval(days => p.days);
end $$;

-- Which items of a kind are featured right now (any member; other listing screens use this to sort and badge).
create or replace function horsegpt.featured_active(p_kind text)
returns table (item_id uuid, featured_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.item_id, max(f.featured_until) from horsegpt.featured_placements f
  where horsegpt.is_member() and f.kind = p_kind and f.status = 'paid' and f.featured_until > now()
  group by f.item_id;
$$;

-- Members' listings for sale (horses for sale or lease, stock for sale), featured first, newest next.
create or replace function horsegpt.featured_listings(p_kind text default null)
returns table (kind text, item_id uuid, title text, detail text, is_mine boolean, featured_until timestamptz, listed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with l as (
    select 'horse_sale'::text as kind, a.id, coalesce(a.barn_name, a.name) as title,
           concat_ws(' · ', case a.sale_status when 'for_lease' then 'For lease' else 'For sale' end, a.breed, a.sex, a.color,
                     case when a.foal_year is not null then 'foaled ' || a.foal_year end) as detail,
           a.owner_id, a.updated_at
    from horsegpt.animals a
    where a.sale_status in ('for_sale', 'for_lease') and a.hidden_at is null
      and (a.visibility = 'members' or a.owner_id = (select auth.uid()))
    union all
    select 'stock_sale', s.id, initcap(s.kind) || ' ' || s.tag,
           concat_ws(' · ', 'For sale', s.sex, s.color, replace(s.use_for, '_', ' '),
                     case when s.weight_lb is not null then s.weight_lb || ' lb' end),
           s.owner_id, s.updated_at
    from horsegpt.stock_animals s where s.for_sale and s.status in ('active', 'resting')
  )
  select l.kind, l.id, l.title, l.detail, l.owner_id = (select auth.uid()),
         (select max(f.featured_until) from horsegpt.featured_placements f
           where f.kind = l.kind and f.item_id = l.id and f.status = 'paid' and f.featured_until > now()),
         l.updated_at
  from l
  where horsegpt.is_member() and (p_kind is null or l.kind = p_kind)
  order by 6 desc nulls last, 7 desc
  limit 500;
$$;

-- Turn finished placements to 'expired' (for a nightly job or the admin; reads already ignore them).
create or replace function horsegpt.featured_expire()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  -- Safe for anyone to run: it only tidies rows whose time is already up.
  update horsegpt.featured_placements set status = 'expired' where status = 'paid' and featured_until <= now();
  get diagnostics n = row_count;
  update horsegpt.featured_placements set status = 'cancelled' where status = 'pending' and created_at < now() - interval '2 days';
  return n;
end $$;

-- ===========================================================================
-- 4. HORSEGPT FOR YOUR BUSINESS (enquiries)
-- ===========================================================================
create table horsegpt.business_enquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  org_name text not null check (char_length(btrim(org_name)) between 2 and 120),
  org_type text not null check (org_type in ('association', 'show_producer', 'breed_registry', 'club', 'other')),
  wants text[] not null default '{}' check (wants <@ array['branded_app', 'member_records', 'entries_results', 'registry_lookup',
    'custom_helper', 'data_import', 'other']::text[]),
  size text check (size is null or size in ('under_100', '100_1000', '1000_10000', 'over_10000')),
  message text not null check (char_length(btrim(message)) between 10 and 4000),
  status text not null default 'new' check (status in ('new', 'talking', 'closed')),
  support_ticket_id uuid references horsegpt.support_tickets (id) on delete set null,
  admin_note text check (admin_note is null or char_length(admin_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_enquiries_user_idx on horsegpt.business_enquiries (user_id, created_at desc);
create index business_enquiries_status_idx on horsegpt.business_enquiries (status, created_at desc);
create index business_enquiries_ticket_idx on horsegpt.business_enquiries (support_ticket_id);
create trigger business_enquiries_touch before update on horsegpt.business_enquiries for each row execute function horsegpt.touch_updated_at();

alter table horsegpt.business_enquiries enable row level security;
alter table horsegpt.business_enquiries force row level security;
create policy business_enquiries_select on horsegpt.business_enquiries for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());
create policy business_enquiries_admin_update on horsegpt.business_enquiries for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());

-- Save an enquiry and open a support ticket for it (the ticket is best effort: the enquiry is kept either way).
create or replace function horsegpt.business_enquiry_create(p_org text, p_type text, p_wants text[], p_size text, p_message text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_ticket uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.business_enquiries b where b.user_id = (select auth.uid()) and b.created_at > now() - interval '1 day') >= 5 then
    raise exception 'HG_LIMIT: 5 enquiries a day; email support@horsegpt.com' using errcode = '54000';
  end if;
  insert into horsegpt.business_enquiries (user_id, org_name, org_type, wants, size, message)
  values ((select auth.uid()), btrim(p_org), p_type, coalesce(p_wants, '{}'), nullif(p_size, ''), btrim(p_message))
  returning id into v_id;
  begin
    select t.id into v_ticket from horsegpt.support_ticket_create('other', left('HorseGPT for your business: ' || btrim(p_org), 160),
      'Business enquiry (' || replace(p_type, '_', ' ') || ')' || E'\n' || 'Wants: ' || coalesce(array_to_string(p_wants, ', '), '') ||
      E'\n' || 'Size: ' || coalesce(p_size, 'not given') || E'\n\n' || btrim(p_message)) t;
    update horsegpt.business_enquiries set support_ticket_id = v_ticket where id = v_id;
  exception when others then
    null; -- ticket limit or support not switched on: the enquiry itself is saved
  end;
  return v_id;
end $$;

-- ===========================================================================
-- GRANTS (RLS still decides rows). anon gets nothing.
-- ===========================================================================
revoke all on horsegpt.race_cards, horsegpt.race_entries, horsegpt.race_picks, horsegpt.stock_animals, horsegpt.stock_use_log,
  horsegpt.stock_health_notes, horsegpt.featured_kinds, horsegpt.featured_placements, horsegpt.business_enquiries from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.race_cards, horsegpt.race_entries, horsegpt.race_picks,
  horsegpt.stock_animals, horsegpt.stock_use_log, horsegpt.stock_health_notes to authenticated;
grant select on horsegpt.featured_kinds, horsegpt.featured_placements to authenticated;
grant update (price_7_cents, price_30_cents, active) on horsegpt.featured_kinds to authenticated;
grant select on horsegpt.business_enquiries to authenticated;
grant update (status, admin_note) on horsegpt.business_enquiries to authenticated;
grant all on horsegpt.featured_placements, horsegpt.featured_kinds to service_role;

revoke all on function horsegpt.race_pick_check(), horsegpt.member_initials(uuid), horsegpt.race_card_picks(uuid),
  horsegpt.race_leaderboard_rows(int), horsegpt.race_card_results(uuid, jsonb), horsegpt.race_entry_form(uuid),
  horsegpt.featured_item_title(text, uuid, boolean), horsegpt.featured_start(text, uuid, int), horsegpt.featured_set_session(uuid, text),
  horsegpt.featured_confirm(uuid, text), horsegpt.featured_active(text), horsegpt.featured_listings(text), horsegpt.featured_expire(),
  horsegpt.business_enquiry_create(text, text, text[], text, text) from public, anon, authenticated;
grant execute on function horsegpt.race_card_picks(uuid), horsegpt.race_leaderboard_rows(int), horsegpt.race_card_results(uuid, jsonb),
  horsegpt.race_entry_form(uuid), horsegpt.featured_start(text, uuid, int), horsegpt.featured_set_session(uuid, text),
  horsegpt.featured_confirm(uuid, text), horsegpt.featured_active(text), horsegpt.featured_listings(text), horsegpt.featured_expire(),
  horsegpt.business_enquiry_create(text, text, text[], text, text) to authenticated;
grant execute on function horsegpt.featured_expire(), horsegpt.featured_active(text) to service_role;
-- member_initials is used inside the picks functions, which run as the member.
grant execute on function horsegpt.member_initials(uuid) to authenticated;
