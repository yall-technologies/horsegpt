-- HorseGPT group E: race picks and handicapping, cattle and other stock, business enquiries.
-- Featured ads were dropped from this group on 2026-12-16: the marketplace (Wave 4, migration 20261217050000) owns them.
-- Sits on top of the backend migrations (needs horsegpt.is_member, is_admin, touch_updated_at, animals with
-- sale_status, results/events/classes, support_ticket_create). Schema horsegpt. Every table: row level security
-- on and forced, policies by auth.uid(), nothing for anon.
--
-- 1. Race picks: race_cards, race_entries, race_picks. HorseGPT doesn't take bets: picks are for fun and points only.
-- 2. Stock: stock_animals, stock_use_log, stock_health_notes. A separate table, not horsegpt.animals: animals.species
--    only allows horse/donkey/mule/other, its sex values are horse words, and every horse list (my_horses(), the care
--    screens) reads animals without a species filter, so steers would show up as horses there.
-- 4. Business enquiries ("HorseGPT for your business"), copied into support tickets.
--
-- UNDO:
--   drop function if exists horsegpt.race_card_picks(uuid), horsegpt.race_leaderboard_rows(int), horsegpt.race_entry_form(uuid),
--     horsegpt.race_card_results(uuid, jsonb), horsegpt.business_enquiry_create(text, text, text[], text, text),
--     horsegpt.race_pick_check(), horsegpt.stock_child_check(), horsegpt.member_initials(uuid);
--   drop table if exists horsegpt.business_enquiries,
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

-- Your stock is yours alone.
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
  horsegpt.stock_health_notes, horsegpt.business_enquiries from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.race_cards, horsegpt.race_entries, horsegpt.race_picks,
  horsegpt.stock_animals, horsegpt.stock_use_log, horsegpt.stock_health_notes to authenticated;
grant select on horsegpt.business_enquiries to authenticated;
grant update (status, admin_note) on horsegpt.business_enquiries to authenticated;

revoke all on function horsegpt.race_pick_check(), horsegpt.member_initials(uuid), horsegpt.race_card_picks(uuid),
  horsegpt.race_leaderboard_rows(int), horsegpt.race_card_results(uuid, jsonb), horsegpt.race_entry_form(uuid),
  horsegpt.business_enquiry_create(text, text, text[], text, text) from public, anon, authenticated;
grant execute on function horsegpt.race_card_picks(uuid), horsegpt.race_leaderboard_rows(int), horsegpt.race_card_results(uuid, jsonb),
  horsegpt.race_entry_form(uuid),
  horsegpt.business_enquiry_create(text, text, text[], text, text) to authenticated;
-- member_initials is used inside the picks functions, which run as the member.
grant execute on function horsegpt.member_initials(uuid) to authenticated;
