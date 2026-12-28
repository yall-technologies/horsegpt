-- Payout rules as rows instead of code: which places are paid, how a purse is split, division gaps, office-charge limits, side pots, rounds, and money to the cent.
-- Additive. Undo: supabase/undo/UNDO_20261226203100_horsegpt_payout_rules.sql

create table if not exists horsegpt.payout_rules (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  association text check (char_length(association) <= 80),
  source_url text check (source_url ~ '^https://[^ ]+$'),
  read_on date,
  note text check (char_length(note) <= 500),
  divisions integer check (divisions between 1 and 6),
  gaps numeric[] not null default '{0.5}' check (cardinality(gaps) between 1 and 5),
  division_splits jsonb not null default '{}'::jsonb check (jsonb_typeof(division_splits) = 'object'),
  places jsonb not null default '[]'::jsonb check (jsonb_typeof(places) = 'array'),
  payback_pct numeric check (payback_pct between 0 and 100),
  max_office_pct numeric check (max_office_pct between 0 and 100),
  big_added_cents bigint check (big_added_cents >= 0),
  big_max_office_pct numeric check (big_max_office_pct between 0 and 100),
  flyer_office_pct numeric check (flyer_office_pct between 0 and 100),
  added_split text not null default 'ratio' check (added_split in ('ratio', 'even')),
  unfilled text not null default 'even' check (unfilled in ('even', 'places', 'keep')),
  prize_tie text not null default 'dice' check (prize_tie in ('dice', 'coin', 'run_off', 'office')),
  active boolean not null default true,
  sort integer not null default 100,
  updated_at timestamptz not null default now()
);
comment on table horsegpt.payout_rules is 'How each association splits a purse. Changed on the admin panel; the source of each is named.';

alter table horsegpt.classes add column if not exists payout_rule_id uuid references horsegpt.payout_rules (id) on delete set null;
alter table horsegpt.classes add column if not exists payout_by text not null default 'hand' check (payout_by in ('hand', 'rule'));
alter table horsegpt.classes add column if not exists gaps numeric[] check (cardinality(gaps) between 1 and 5);
alter table horsegpt.classes add column if not exists added_split text check (added_split in ('ratio', 'even'));
alter table horsegpt.classes add column if not exists unfilled text check (unfilled in ('even', 'places', 'keep'));
alter table horsegpt.classes add column if not exists rides_on uuid references horsegpt.classes (id) on delete cascade;
alter table horsegpt.classes add column if not exists rides_as text check (rides_as in ('next_go', 'short_go', 'average', 'sidepot', 'carryover'));
alter table horsegpt.classes add column if not exists parent_share_pct numeric not null default 0 check (parent_share_pct between 0 and 100);
alter table horsegpt.classes add column if not exists round_no integer not null default 1 check (round_no between 1 and 10);
alter table horsegpt.classes add column if not exists needs_rework boolean not null default false;
alter table horsegpt.entries add column if not exists from_entry_id uuid;
create index if not exists entries_from_entry_idx on horsegpt.entries (from_entry_id) where from_entry_id is not null;
create index if not exists classes_payout_rule_idx on horsegpt.classes (payout_rule_id) where payout_rule_id is not null;
create index if not exists classes_rides_on_idx on horsegpt.classes (rides_on) where rides_on is not null;
grant select (payout_rule_id, payout_by, gaps, added_split, unfilled, rides_on, rides_as, parent_share_pct, round_no, needs_rework) on horsegpt.classes to authenticated;
grant insert (payout_rule_id, payout_by, gaps, added_split, unfilled), update (payout_rule_id, payout_by, gaps, added_split, unfilled) on horsegpt.classes to authenticated;
comment on column horsegpt.classes.rides_on is 'The class whose runs this one uses: a later round, the short go, the average, a side pot or a carryover.';
comment on column horsegpt.classes.needs_rework is 'Something changed after the placings and money were worked out. Nobody is paid from this class until they are worked out again.';
comment on column horsegpt.entries.from_entry_id is 'The entry of the first class this one was made from: a later go or a side pot. Not a foreign key, so a class can be deleted with its rounds.';
comment on column horsegpt.classes.parent_share_pct is 'How much of the first class purse this round pays.';

alter table horsegpt.results add column if not exists prize_rank integer check (prize_rank between 1 and 100);
grant select (prize_rank) on horsegpt.results to authenticated;
comment on column horsegpt.results.prize_rank is 'Who takes the prize when a place is tied. The money is always shared.';

create table if not exists horsegpt.class_payees (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references horsegpt.classes (id) on delete cascade,
  payee_role text not null check (payee_role in ('owner', 'breeder', 'stallion_owner', 'nominator', 'slot_holder')),
  pct numeric not null check (pct > 0 and pct <= 100),
  unique (class_id, payee_role)
);
comment on table horsegpt.class_payees is 'Who besides the rider is paid from a class, and what percent of each place.';

alter table horsegpt.payout_rules enable row level security;
alter table horsegpt.payout_rules force row level security;
alter table horsegpt.class_payees enable row level security;
alter table horsegpt.class_payees force row level security;
create policy payout_rules_read on horsegpt.payout_rules for select to authenticated using ((select horsegpt.is_member()));
create policy class_payees_read on horsegpt.class_payees for select to authenticated
  using ((select auth.uid()) is not null and exists (select 1 from horsegpt.classes c where c.id = class_id and horsegpt.can_view_event(c.event_id)));
revoke all on horsegpt.payout_rules, horsegpt.class_payees from public, anon, authenticated;
grant select on horsegpt.payout_rules, horsegpt.class_payees to authenticated;
grant select, insert, update, delete on horsegpt.payout_rules, horsegpt.class_payees to service_role;

insert into horsegpt.payout_rules (key, name, association, source_url, read_on, note, divisions, gaps, division_splits, places, payback_pct, max_office_pct, big_added_cents, big_max_office_pct, flyer_office_pct, added_split, unfilled, sort) values
  ('house', 'Standard split', null, null, null, 'A plain split for any show. Change it to fit yours.', null, '{0.5}',
   '{"1":[100],"2":[60,40],"3":[50,30,20],"4":[35,30,20,15],"5":[30,25,20,15,10],"6":[28,22,18,14,10,8]}',
   '[[1,10,[100]],[11,20,[60,40]],[21,40,[50,30,20]],[41,80,[40,30,20,10]],[81,120,[30,25,20,15,10]],[121,null,[25,20,18,15,12,10]]]', null, null, null, null, null, 'ratio', 'even', 10),
  ('nbha_3d', 'NBHA 3D', 'NBHA', 'https://nbha.com/membership/rules/payout/', '2026-12-26', 'Section D. A second between divisions.', 3, '{1}', '{"3":[50,30,20]}',
   '[[1,10,[100]],[11,15,[60,40]],[16,30,[50,30,20]],[31,60,[40,30,20,10]],[61,90,[30,25,20,15,10]],[91,120,[28,22,18,14,10,8]],[121,150,[26,20,15,12,10,9,8]],[151,180,[24,18,15,12,10,8,7,6]],[181,210,[22,16,14,12,10,8,7,6,5]],[211,null,[20,15,13,11,10,8,6.5,6,5.5,5]]]', null, 25, 100000, 30, 25, 'ratio', 'even', 20),
  ('nbha_4d', 'NBHA 4D', 'NBHA', 'https://nbha.com/membership/rules/payout/', '2026-12-26', 'Section D. Half seconds, or 0.5, 0.5 and 1 when the show picks it.', 4, '{0.5}', '{"4":[35,30,20,15]}',
   '[[1,12,[100]],[13,20,[60,40]],[21,40,[50,30,20]],[41,80,[40,30,20,10]],[81,120,[30,25,20,15,10]],[121,160,[28,22,18,14,10,8]],[161,200,[26,20,15,12,10,9,8]],[201,null,[24,18,15,12,10,8,7,6]]]', null, 25, 100000, 30, 25, 'ratio', 'even', 30),
  ('nbha_4d_b', 'NBHA 4D, Option B', 'NBHA', 'https://nbha.com/membership/rules/payout/', '2026-12-26', 'Section D, Option B. The printed table leaves out 361 to 370 entries; those pay like the row above them.', 4, '{0.5}', '{"4":[32,28,22,18]}',
   '[[1,16,[100]],[17,33,[60,40]],[34,66,[50,30,20]],[67,95,[40,30,20,10]],[96,133,[30,25,20,15,10]],[134,166,[28,22,18,14,10,8]],[167,200,[26,20,15,12,10,9,8]],[201,240,[24,18,15,12,10,8,7,6]],[241,280,[22,18,15,12,10,8,6,5,4]],[281,320,[20,18,15,12,9.5,7.5,6,5,4,3]],[321,370,[19,17,14.5,12,9.5,7,6,5,4,3.5,2.5]],[371,null,[19,17,14,11,9,7,5.5,5,4,3.5,2.75,2.25]]]', null, 25, 100000, 30, 25, 'ratio', 'even', 40),
  ('nbha_5d', 'NBHA 5D', 'NBHA', 'https://nbha.com/membership/rules/payout/', '2026-12-26', 'Section D. Check the places against the printed table: its columns are hard to read.', 5, '{0.5}', '{"5":[30,25,20,15,10]}',
   '[[1,20,[100]],[21,40,[60,40]],[41,80,[50,30,20]],[81,150,[40,30,20,10]],[151,200,[30,25,20,15,10]],[201,null,[28,22,18,14,10,8]]]', null, 25, 100000, 30, 25, 'ratio', 'even', 50),
  ('nbha_5d_b', 'NBHA 5D, Option B', 'NBHA', 'https://nbha.com/membership/rules/payout/', '2026-12-26', 'Section D, Option B. The printed table lists 251 to 300 twice; this uses its first row.', 5, '{0.5}', '{"5":[26,23,20,17,14]}',
   '[[1,25,[100]],[26,50,[60,40]],[51,100,[50,30,20]],[101,143,[40,30,20,10]],[144,200,[30,25,20,15,10]],[201,250,[28,22,18,14,10,8]],[251,300,[26,20,15,12,10,9,8]],[301,350,[22,18,15,12,10,8,6,5,4]],[351,400,[20,18,15,12,9.5,7.5,6,5,4,3]],[401,450,[19,17,14.5,12,9.5,7,6,5,4,3.5,2.5]],[451,null,[19,17,14,11,9,7,5.5,5,4,3.5,2.75,2.25]]]', null, 25, 100000, 30, 25, 'ratio', 'even', 60),
  ('futurity_75', 'Futurity, 75% of fees plus all added money', null, null, null, 'Pays back 75 percent of the fees and every added dollar. Set the shares of each round on the class.', null, '{0.5}',
   '{"1":[100],"2":[60,40],"3":[50,30,20],"4":[35,30,20,15],"5":[30,25,20,15,10]}',
   '[[1,10,[100]],[11,20,[60,40]],[21,40,[50,30,20]],[41,80,[40,30,20,10]],[81,120,[30,25,20,15,10]],[121,null,[25,20,18,15,12,10]]]', 75, 25, null, null, null, 'ratio', 'even', 70)
on conflict (key) do nothing;

-- Admin: change a rule. Every change is written to the audit log with a reason.
create or replace function horsegpt.payout_rule_save(p_id uuid, p jsonb, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; v_old jsonb; r record; v_sum numeric;
begin
  if not horsegpt.is_admin() then raise exception 'HG_NOT_ALLOWED: staff only' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'HG_REASON: say why' using errcode = '22023'; end if;
  for r in select s.key, s.value from jsonb_each(coalesce(p -> 'division_splits', '{}'::jsonb)) s loop
    select sum(x::numeric) into v_sum from jsonb_array_elements_text(r.value) x;
    if abs(coalesce(v_sum, 0) - 100) > 0.05 then raise exception 'HG_NOT_100: the shares for % divisions add up to %', r.key, coalesce(v_sum, 0) using errcode = '22023'; end if;
  end loop;
  for r in select s.value from jsonb_array_elements(coalesce(p -> 'places', '[]'::jsonb)) s loop
    select sum(x::numeric) into v_sum from jsonb_array_elements_text(r.value -> 2) x;
    if abs(coalesce(v_sum, 0) - 100) > 0.05 then raise exception 'HG_NOT_100: the places from % entries add up to %', r.value ->> 0, coalesce(v_sum, 0) using errcode = '22023'; end if;
  end loop;
  if v_id is null then
    insert into horsegpt.payout_rules (key, name) values (left('own_' || replace(gen_random_uuid()::text, '-', ''), 30), btrim(p ->> 'name')) returning id into v_id;
  else select to_jsonb(x) into v_old from horsegpt.payout_rules x where x.id = v_id for update;
    if v_old is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  update horsegpt.payout_rules x set
    name = coalesce(nullif(btrim(p ->> 'name'), ''), x.name), association = case when p ? 'association' then nullif(btrim(p ->> 'association'), '') else x.association end,
    note = case when p ? 'note' then nullif(btrim(p ->> 'note'), '') else x.note end,
    divisions = case when p ? 'divisions' then (p ->> 'divisions')::int else x.divisions end,
    gaps = case when p ? 'gaps' then array(select g::numeric from jsonb_array_elements_text(p -> 'gaps') g) else x.gaps end,
    division_splits = coalesce(p -> 'division_splits', x.division_splits), places = coalesce(p -> 'places', x.places),
    payback_pct = case when p ? 'payback_pct' then (p ->> 'payback_pct')::numeric else x.payback_pct end,
    max_office_pct = case when p ? 'max_office_pct' then (p ->> 'max_office_pct')::numeric else x.max_office_pct end,
    big_added_cents = case when p ? 'big_added_cents' then (p ->> 'big_added_cents')::bigint else x.big_added_cents end,
    big_max_office_pct = case when p ? 'big_max_office_pct' then (p ->> 'big_max_office_pct')::numeric else x.big_max_office_pct end,
    flyer_office_pct = case when p ? 'flyer_office_pct' then (p ->> 'flyer_office_pct')::numeric else x.flyer_office_pct end,
    added_split = coalesce(p ->> 'added_split', x.added_split), unfilled = coalesce(p ->> 'unfilled', x.unfilled), prize_tie = coalesce(p ->> 'prize_tie', x.prize_tie),
    active = coalesce((p ->> 'active')::boolean, x.active), updated_at = now()
   where x.id = v_id;
  perform horsegpt.audit_write('payout_rule_save', 'payout_rule', v_id::text, v_old, (select to_jsonb(x) from horsegpt.payout_rules x where x.id = v_id), p_reason);
  return v_id;
end $$;

-- One rider, however the entry was typed: their profile, else the name on the entry, else who sent it in.
create or replace function horsegpt.entry_rider_key(p_profile uuid, p_name text, p_entrant uuid)
returns text language sql immutable set search_path = '' as $$
  select coalesce(p_profile::text, nullif(lower(btrim(p_name)), ''), p_entrant::text, '');
$$;
create or replace function horsegpt.entry_horse_key(p_animal uuid, p_registry text, p_name text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(p_animal::text, nullif(p_registry, ''), nullif(lower(btrim(p_name)), ''), '');
$$;

create or replace function horsegpt.class_live_entries(p_class uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from horsegpt.entries n join horsegpt.classes c on c.id = p_class
   where n.class_id = case when c.rides_as = 'average' then c.rides_on else c.id end and n.status not in ('scratched', 'cancelled');
$$;

-- A change after a class was worked out: say so on the class, and on every class that rides on it.
create or replace function horsegpt.class_flag_rework(p_class uuid, p_self boolean default true)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.classes c set needs_rework = true
   where ((p_self and c.id = p_class) or c.rides_on = p_class) and c.status in ('results_in', 'final') and not c.needs_rework
     and exists (select 1 from horsegpt.results r where r.class_id = c.id and r.upload_id is null);
$$;
create or replace function horsegpt.class_change_rework()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.needs_rework := new.needs_rework or exists (select 1 from horsegpt.results r where r.class_id = new.id and r.upload_id is null);
  return new;
end $$;
create trigger classes_rework before update on horsegpt.classes for each row
  when ((old.needs_rework and not new.needs_rework and current_user = 'authenticated') or old.status in ('results_in', 'final') and (old.division_count, old.d_split, old.gaps, old.payout_by, old.payout_rule_id, old.places_paid, old.payback_pct, old.added_split, old.unfilled, old.entry_fee_cents, old.office_fee_cents, old.added_money_cents, old.parent_share_pct)
    is distinct from (new.division_count, new.d_split, new.gaps, new.payout_by, new.payout_rule_id, new.places_paid, new.payback_pct, new.added_split, new.unfilled, new.entry_fee_cents, new.office_fee_cents, new.added_money_cents, new.parent_share_pct))
  execute function horsegpt.class_change_rework();

-- A scratched entry can't place or be paid: its run is set aside, and comes back if the entry does. Once it ran, only the show office can scratch it.
create or replace function horsegpt.entry_runs_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_out boolean := new.status in ('scratched', 'cancelled');
begin
  if tg_op = 'INSERT' then
    perform horsegpt.class_flag_rework(new.class_id);
    return null;
  end if;
  if v_out = (old.status in ('scratched', 'cancelled')) then return null; end if;
  if v_out then
    if (select auth.uid()) is not null and not horsegpt.can_run_event(new.event_id)
       and exists (select 1 from horsegpt.results r where r.entry_id = new.id and r.status in ('unofficial', 'official', 'corrected')) then
      raise exception 'HG_RAN: this run is already saved. Ask the show office' using errcode = '42501';
    end if;
    update horsegpt.results r set status = 'superseded' where r.entry_id = new.id and r.upload_id is null and r.status in ('unofficial', 'official', 'corrected');
  else
    update horsegpt.results r set status = 'unofficial', place = null, division = null, tie_count = 1
     where r.id = (select x.id from horsegpt.results x where x.entry_id = new.id and x.upload_id is null order by x.created_at desc limit 1) and r.status = 'superseded';
  end if;
  perform horsegpt.class_flag_rework(new.class_id);
  return null;
end $$;
create trigger entries_runs_follow after insert or update of status on horsegpt.entries for each row execute function horsegpt.entry_runs_follow();

-- One payout row per person paid, made from what each result pays now. Rows stay the same rows, so names typed in are kept.
-- Shares that came in a results file stay with who the file named.
create or replace function horsegpt.class_payouts_sync(p_class uuid, p_result uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.result_payouts rp set amount_cents = coalesce(
      (select floor(r.money_cents * k.pct / 100) from horsegpt.class_payees k where k.class_id = p_class and k.payee_role = rp.payee_role),
      case when r.upload_id is null then 0 else least(rp.amount_cents, r.money_cents) end)
    from horsegpt.results r where rp.result_id = r.id and r.class_id = p_class and (p_result is null or r.id = p_result) and r.status in ('unofficial', 'official', 'corrected') and rp.payee_role <> 'rider';
  insert into horsegpt.result_payouts (result_id, payee_role, payee_name, amount_cents)
  select r.id, k.payee_role, case when k.payee_role = 'owner' then r.owner_name end, floor(r.money_cents * k.pct / 100)
    from horsegpt.results r join horsegpt.class_payees k on k.class_id = p_class
   where r.class_id = p_class and (p_result is null or r.id = p_result) and r.status in ('unofficial', 'official', 'corrected') and r.money_cents > 0
     and not exists (select 1 from horsegpt.result_payouts x where x.result_id = r.id and x.payee_role = k.payee_role);
  delete from horsegpt.result_payouts rp using horsegpt.results r
   where rp.result_id = r.id and r.class_id = p_class and (p_result is null or r.id = p_result) and rp.payee_role = 'rider' and r.status in ('unofficial', 'official', 'corrected');
  insert into horsegpt.result_payouts (result_id, payee_role, payee_name, payee_profile_id, amount_cents)
  select r.id, 'rider', r.rider_name, r.rider_profile_id, r.money_cents - o.others
    from horsegpt.results r cross join lateral (select coalesce(sum(x.amount_cents), 0)::bigint others from horsegpt.result_payouts x where x.result_id = r.id) o
   where r.class_id = p_class and (p_result is null or r.id = p_result) and r.status in ('unofficial', 'official', 'corrected') and r.money_cents > o.others;
end $$;

-- What a class pays: its own fees and added money, less what its later rounds take, plus its share of the class it rides on.
create or replace function horsegpt.class_own_purse(p_class uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select p.purse_cents from horsegpt.classes c
    left join horsegpt.payout_rules u on u.id = c.payout_rule_id
    cross join lateral horsegpt.payout_calc((select count(*)::int from horsegpt.entries n where n.class_id = c.id and n.status not in ('scratched', 'cancelled')),
      c.entry_fee_cents, c.office_fee_cents, c.added_money_cents, coalesce(c.payback_pct, u.payback_pct, 100)) p
   where c.id = p_class;
$$;
create or replace function horsegpt.class_pays(p_class uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.class_own_purse(c.id), 0)
         - coalesce((select sum(floor(horsegpt.class_own_purse(c.id) * k.parent_share_pct / 100)) from horsegpt.classes k where k.rides_on = c.id), 0)::bigint
         + case when c.rides_on is null then 0 else floor(horsegpt.class_own_purse(c.rides_on) * c.parent_share_pct / 100)::bigint end
    from horsegpt.classes c where c.id = p_class;
$$;

create or replace function horsegpt.class_purse(p_class uuid)
returns table (entries integer, gross_cents bigint, office_cents bigint, added_cents bigint, purse_cents bigint, nbha_rule_ok boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare c horsegpt.classes%rowtype; u horsegpt.payout_rules%rowtype; v_n int; v_office numeric;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_view_event(c.event_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select * into u from horsegpt.payout_rules x where x.id = c.payout_rule_id;
  if u.id is null then select * into u from horsegpt.payout_rules x where x.key = 'nbha_4d'; end if;
  select count(*)::int into v_n from horsegpt.entries en where en.class_id = p_class and en.status not in ('scratched', 'cancelled');
  v_office := case when c.entry_fee_cents > 0 then 100.0 * least(c.office_fee_cents, c.entry_fee_cents) / c.entry_fee_cents end;
  return query
    select v_n, p.gross_cents, p.office_cents, c.added_money_cents, horsegpt.class_pays(p_class),
           case when v_office is null or u.max_office_pct is null then null
                else v_office <= u.max_office_pct or (u.big_added_cents is not null and c.added_money_cents >= u.big_added_cents and v_office <= u.big_max_office_pct) end
    from horsegpt.payout_calc(v_n, c.entry_fee_cents, c.office_fee_cents, c.added_money_cents, coalesce(c.payback_pct, u.payback_pct, 100)) p;
end $$;

-- The payout plan a rule gives a class right now: each division's purse and the percent of each place.
create or replace function horsegpt.class_payout_plan(p_class uuid, p_rule uuid default null)
returns table (division text, sort integer, purse_cents bigint, pcts numeric[], entries integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare c horsegpt.classes%rowtype; u horsegpt.payout_rules%rowtype; v_n int; v_split numeric[]; v_pcts numeric[]; v_purse bigint; v_added bigint;
begin
  select * into c from horsegpt.classes x where x.id = p_class;
  if not found or not horsegpt.can_view_event(c.event_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select * into u from horsegpt.payout_rules x where x.id = coalesce(p_rule, c.payout_rule_id);
  if u.id is null then select * into u from horsegpt.payout_rules x where x.key = 'house'; end if;
  v_n := horsegpt.class_live_entries(p_class);
  v_purse := horsegpt.class_pays(p_class);
  select array_agg(x::numeric order by o) into v_split from jsonb_array_elements_text(u.division_splits -> c.division_count::text) with ordinality t(x, o);
  if v_split is null then
    select array_agg(x::numeric order by o) into v_split from horsegpt.payout_rules h, jsonb_array_elements_text(h.division_splits -> c.division_count::text) with ordinality t(x, o) where h.key = 'house';
  end if;
  if v_split is null then select array_agg(100.0 / c.division_count) into v_split from generate_series(1, c.division_count); end if;
  select array_agg(x::numeric order by o) into v_pcts from (
    select b.value -> 2 pl from jsonb_array_elements(u.places) with ordinality b(value, n)
     where case when c.places_paid is null then b.value ->> 1 is null or v_n <= (b.value ->> 1)::int else jsonb_array_length(b.value -> 2) = c.places_paid end
     order by b.n limit 1) f, jsonb_array_elements_text(f.pl) with ordinality t(x, o);
  if v_pcts is null and c.places_paid > 0 then -- no row for that many places: first counts most, last counts one
    select array_agg(round(100.0 * (c.places_paid - g + 1) / (c.places_paid * (c.places_paid + 1) / 2.0), 4) order by g) into v_pcts from generate_series(1, c.places_paid) g;
  end if;
  v_added := case when coalesce(c.added_split, u.added_split) = 'even' and c.rides_on is null then least(c.added_money_cents, v_purse) else 0 end;
  return query
    select g || 'D', g,
           (round((v_purse - v_added) * coalesce(s.upto, 0) / s.whole) - round((v_purse - v_added) * coalesce(s.upto - v_split[g], 0) / s.whole)
            + round(v_added * g / c.division_count::numeric) - round(v_added * (g - 1) / c.division_count::numeric))::bigint,
           coalesce(v_pcts, '{100}'::numeric[]), v_n
      from generate_series(1, c.division_count) g
      cross join lateral (select (select sum(v) from unnest(v_split[1:g]) v) upto, (select sum(v) from unnest(v_split) v) whole) s;
end $$;

-- Where each division starts, from the fastest time and the gaps of the class (or its rule, or its one split).
create or replace function horsegpt.class_cutoffs(p_class uuid, p_fastest numeric)
returns table (division text, sort integer, starts_at_seconds numeric)
language sql stable security definer set search_path = '' as $$
  select g || 'D', g, p_fastest + coalesce((select sum(k.gaps[least(i, cardinality(k.gaps))]) from generate_series(1, g - 1) i), 0)
    from (select c.division_count n, coalesce(c.gaps, case when c.payout_by = 'rule' then u.gaps end, array[c.d_split]) gaps
            from horsegpt.classes c left join horsegpt.payout_rules u on u.id = c.payout_rule_id where c.id = p_class) k
    cross join generate_series(1, k.n) g
   where p_fastest is not null;
$$;

-- Bring the runs over for a class that rides on another: a side pot or carryover takes the same run, an average adds up every round.
-- An entry made from the first class finds its runs by that link; one typed in finds them by rider and horse.
create or replace function horsegpt.class_pull_runs(p_class uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_src uuid; r record; v_id uuid; v_ids uuid[] := '{}';
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if c.rides_on is null or c.rides_as not in ('sidepot', 'carryover', 'average') then return 0; end if;
  select e.data_source_id into v_src from horsegpt.events e where e.id = c.event_id;
  for r in
    with rounds as (select k.id from horsegpt.classes k where k.id = c.rides_on or (c.rides_as = 'average' and k.rides_on = c.rides_on and k.rides_as in ('next_go', 'short_go'))),
    found as (
      select x.*, case when x.class_id = c.rides_on then x.entry_id else n.from_entry_id end src, horsegpt.entry_rider_key(x.rider_profile_id, x.rider_name, null) rk, horsegpt.entry_horse_key(x.animal_id, x.registry_horse_id, x.horse_name) hk
        from horsegpt.results x join rounds on rounds.id = x.class_id left join horsegpt.entries n on n.id = x.entry_id
       where x.status in ('unofficial', 'official', 'corrected') and (n.id is null or n.status not in ('scratched', 'cancelled'))),
    runs as (select distinct on (f.class_id, coalesce(f.src::text, f.rk || '|' || f.hk)) f.* from found f order by f.class_id, coalesce(f.src::text, f.rk || '|' || f.hk), f.created_at desc),
    who as (
      select case when c.rides_as = 'average' then null else n.id end entry_id, case when c.rides_as = 'average' then n.id else n.from_entry_id end src,
             horsegpt.entry_rider_key(n.rider_profile_id, coalesce(n.rider_name, (select p.name from horsegpt.profiles p where p.id = n.rider_profile_id)), null) rk,
             horsegpt.entry_horse_key(n.animal_id, n.registry_horse_id, coalesce(n.horse_name, (select a.name from horsegpt.animals a where a.id = n.animal_id))) hk
        from horsegpt.entries n where n.class_id = case when c.rides_as = 'average' then c.rides_on else c.id end and n.status not in ('scratched', 'cancelled'))
    select w.entry_id, w.src, w.rk, w.hk, count(s.id) runs, (select count(*) from rounds) need, bool_or(s.no_time_code is not null) missed,
           sum(s.time_seconds) secs, sum(s.score) score, min(s.no_time_code) code, (array_agg(s.id order by s.created_at))[1] first_run
      from who w join runs s on case when w.src is not null and s.src is not null then s.src = w.src else s.rk = w.rk and s.hk = w.hk end group by w.entry_id, w.src, w.rk, w.hk
  loop
    select x.id into v_id from horsegpt.results x where x.class_id = p_class and x.status in ('unofficial', 'official', 'corrected') and not (x.id = any (v_ids))
       and (x.entry_id = r.entry_id or ((x.entry_id is null or r.entry_id is null) and horsegpt.entry_rider_key(x.rider_profile_id, x.rider_name, null) = r.rk and horsegpt.entry_horse_key(x.animal_id, x.registry_horse_id, x.horse_name) = r.hk))
     order by (x.entry_id is not distinct from r.entry_id) desc, x.created_at desc limit 1;
    if v_id is null then
      insert into horsegpt.results (event_id, class_id, entry_id, data_source_id, status, recorded_by, recorded_device)
      values (c.event_id, p_class, r.entry_id, v_src, 'unofficial', (select auth.uid()), 'round') returning id into v_id;
    end if;
    update horsegpt.results x set
      back_number = f.back_number, run_order = f.run_order, horse_name = f.horse_name, animal_id = f.animal_id, registry_horse_id = f.registry_horse_id, rider_name = f.rider_name, rider_profile_id = f.rider_profile_id, owner_name = f.owner_name,
      time_seconds = case when r.missed or r.runs < r.need then null else r.secs end, time_text = case when r.missed or r.runs < r.need then null else r.secs::text end,
      score = case when r.missed or r.runs < r.need then null else r.score end, no_time_code = case when r.missed then coalesce(r.code, 'NT') when r.runs < r.need then 'NT' end
      from horsegpt.results f where f.id = r.first_run and x.id = v_id;
    v_ids := v_ids || v_id;
  end loop;
  -- a run brought over before, for an entry that is out now
  update horsegpt.results x set status = 'superseded'
   where x.class_id = p_class and x.status in ('unofficial', 'official', 'corrected') and x.upload_id is null and (x.recorded_device = 'round' or x.corrected_from is not null) and not (x.id = any (v_ids));
  return cardinality(v_ids);
end $$;

-- Work out divisions, places and money. Every dollar of the purse is paid, ties share to the cent, and nothing is lost to rounding.
create or replace function horsegpt.class_finalize(p_class uuid, p_official boolean default true)
returns integer language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_fast numeric; v_n int; v_scored int; v_unfilled text; v_kept boolean;
begin
  select * into c from horsegpt.classes where id = p_class for update;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  perform horsegpt.class_pull_runs(p_class);
  update horsegpt.results r set status = 'superseded' from horsegpt.entries n
   where r.class_id = p_class and n.id = r.entry_id and n.status in ('scratched', 'cancelled') and r.upload_id is null and r.status in ('unofficial', 'official', 'corrected');
  -- divisions the class no longer has take their old purses with them
  delete from horsegpt.class_divisions d where d.class_id = p_class and d.division not in (select g || 'D' from generate_series(1, c.division_count) g);
  -- money typed in by hand is paid just as typed, unless the office picks what happens to empty places
  select coalesce(c.unfilled, u.unfilled, case c.payout_by when 'hand' then 'keep' else 'even' end) into v_unfilled from (select 1) one left join horsegpt.payout_rules u on u.id = c.payout_rule_id;
  select min(r.time_seconds) into v_fast from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.time_seconds is not null and r.no_time_code is null;
  select count(*) into v_scored from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.score is not null and r.no_time_code is null;
  if c.payout_by = 'rule' then
    insert into horsegpt.class_divisions (class_id, division, sort, purse_cents, payout_pcts)
    select p_class, p.division, p.sort, p.purse_cents, p.pcts from horsegpt.class_payout_plan(p_class) p
    on conflict (class_id, division) do update set purse_cents = excluded.purse_cents, payout_pcts = excluded.payout_pcts, sort = excluded.sort;
  end if;
  select exists (select 1 from horsegpt.class_divisions d where d.class_id = p_class and d.purse_cents is not null) into v_kept;
  update horsegpt.results r set division = null, place = null, tie_count = 1, money_cents = case when v_kept then 0 else r.money_cents end
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and (r.no_time_code is not null or (case when v_fast is not null then r.time_seconds is null else r.score is null end));
  -- Timed: the gaps make the divisions, fastest wins. Judged: one division, highest score wins.
  if v_fast is not null then
    insert into horsegpt.class_divisions (class_id, division, sort, cutoff_seconds)
    select p_class, d.division, d.sort, d.starts_at_seconds from horsegpt.class_cutoffs(p_class, v_fast) d
    on conflict (class_id, division) do update set cutoff_seconds = excluded.cutoff_seconds;
    update horsegpt.results r set division = (select d.division from horsegpt.class_cutoffs(p_class, v_fast) d where d.starts_at_seconds <= r.time_seconds order by d.sort desc limit 1)
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.time_seconds is not null and r.no_time_code is null;
  elsif v_scored > 0 then
    insert into horsegpt.class_divisions (class_id, division, sort) values (p_class, '1D', 1) on conflict (class_id, division) do update set cutoff_seconds = null;
    update horsegpt.results r set division = '1D'
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.score is not null and r.no_time_code is null;
  end if;
  update horsegpt.class_divisions d set entries_count = (select count(*) from horsegpt.results r where r.class_id = p_class and r.division = d.division and r.status in ('unofficial', 'official', 'corrected'))
   where d.class_id = p_class;
  with ranked as (
    select r.id, rank() over (partition by r.division order by case when v_fast is not null then r.time_seconds else - r.score end) pl,
           count(*) over (partition by r.division, case when v_fast is not null then r.time_seconds else - r.score end) tc
      from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.division is not null and r.no_time_code is null)
  update horsegpt.results r set place = ranked.pl, tie_count = ranked.tc, prize_rank = case when r.place is distinct from ranked.pl or r.tie_count is distinct from ranked.tc then null else r.prize_rank end
    from ranked where ranked.id = r.id;
  if v_kept then
    with d as (
      select x.division, x.sort, x.purse_cents, x.payout_pcts, x.entries_count n from horsegpt.class_divisions x where x.class_id = p_class and x.purse_cents is not null and cardinality(x.payout_pcts) > 0),
    -- a division nobody placed in hands its money to the ones somebody did
    e as (
      select d.*, sum(d.purse_cents) over (order by d.sort) upto, sum(d.purse_cents) over () filled, case when v_unfilled = 'keep' then sum(d.purse_cents) over () else (select sum(y.purse_cents) from horsegpt.class_divisions y where y.class_id = p_class) end whole
        from d where d.n > 0),
    f as (select e.*, case when e.filled = 0 then 0 else round(e.whole * e.upto / e.filled) - round(e.whole * (e.upto - e.purse_cents) / e.filled) end pays from e),
    w as (
      select f.division, f.pays, g pos,
             f.payout_pcts[g] * case when v_unfilled = 'places' and t.got > 0 then t.every_pct / t.got else 1 end
             + case when v_unfilled = 'even' then (t.every_pct - t.got) / least(f.n, cardinality(f.payout_pcts)) else 0 end pct
        from f cross join lateral generate_series(1, least(f.n, cardinality(f.payout_pcts))) g
        cross join lateral (select (select sum(v) from unnest(f.payout_pcts) v) every_pct, (select sum(v) from unnest(f.payout_pcts[1 : f.n]) v) got) t),
    cents as (
      select w.division, w.pos, round(w.pays * sum(w.pct) over (partition by w.division order by w.pos) / 100) - round(w.pays * (sum(w.pct) over (partition by w.division order by w.pos) - w.pct) / 100) amt from w),
    line as (
      select r.id, r.division, r.place, row_number() over (partition by r.division order by r.place, r.run_order nulls last, r.id) pos, row_number() over (partition by r.division, r.place order by r.run_order nulls last, r.id) k, count(*) over (partition by r.division, r.place) m
        from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.place is not null),
    pay as (
      select l.id, l.k, l.m, coalesce(sum(x.amt) over (partition by l.division, l.place), 0)::bigint pot from line l left join cents x on x.division = l.division and x.pos = l.pos)
    update horsegpt.results r set money_cents = pay.pot / pay.m + case when pay.k <= pay.pot % pay.m then 1 else 0 end from pay where pay.id = r.id;
  end if;
  perform horsegpt.class_payouts_sync(p_class);
  if p_official then
    update horsegpt.results r set status = 'official', as_of = current_date where r.class_id = p_class and r.status = 'unofficial';
  end if;
  update horsegpt.classes set status = case when p_official then 'final' else 'results_in' end, needs_rework = false where id = p_class;
  select count(*) into v_n from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected');
  return v_n;
end $$;

-- Who gets the buckle when a place is tied: a fair roll, written down so it can be shown.
create or replace function horsegpt.class_tie_roll(p_class uuid, p_division text, p_place integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_n int;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  with t as (
    select r.id, row_number() over (order by md5(gen_random_uuid()::text)) k from horsegpt.results r
     where r.class_id = p_class and r.division = p_division and r.place = p_place and r.tie_count > 1 and r.status in ('unofficial', 'official', 'corrected'))
  update horsegpt.results r set prize_rank = t.k from t where t.id = r.id;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'HG_NO_TIE: nobody is tied there' using errcode = '22023'; end if;
  perform horsegpt.audit_write('prize_tie_roll', 'class', p_class::text, null,
    (select jsonb_agg(jsonb_build_object('result', r.id, 'rank', r.prize_rank) order by r.prize_rank) from horsegpt.results r where r.class_id = p_class and r.division = p_division and r.place = p_place and r.prize_rank is not null), null);
  return v_n;
end $$;

-- Who else is paid from a class, as percents of each place. The rider gets the rest.
create or replace function horsegpt.class_payees_save(p_class uuid, p jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_event uuid; v_n int;
begin
  select c.event_id into v_event from horsegpt.classes c where c.id = p_class;
  if v_event is null or not horsegpt.can_run_event(v_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if (select coalesce(sum(x.value::numeric), 0) from jsonb_each_text(p) x) > 100 then raise exception 'HG_OVER_100: that is more than the whole place' using errcode = '22023'; end if;
  delete from horsegpt.class_payees k where k.class_id = p_class;
  insert into horsegpt.class_payees (class_id, payee_role, pct) select p_class, x.key, x.value::numeric from jsonb_each_text(p) x where x.value::numeric > 0;
  get diagnostics v_n = row_count;
  perform horsegpt.class_payouts_sync(p_class) where exists (select 1 from horsegpt.classes c where c.id = p_class and c.status in ('results_in', 'final'));
  return v_n;
end $$;
create or replace function horsegpt.payout_name_save(p_payout uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.result_payouts rp set payee_name = nullif(left(btrim(p_name), 120), '')
    from horsegpt.results r where rp.id = p_payout and r.id = rp.result_id and rp.payee_role <> 'rider' and horsegpt.can_run_event(r.event_id);
  if not found then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
end $$;

-- Add a round or a pot that rides on a class: a second go, a short go for the fastest, the average, a side pot. Or let a class already there use its runs.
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
      payout_rule_id, payout_by, gaps, added_split, unfilled, rides_on, rides_as, parent_share_pct, round_no, starts_at)
  values (c.event_id, left(coalesce(nullif(btrim(p ->> 'name'), ''), c.name || case v_as when 'next_go' then ' - Go ' || (v_round + 1) when 'short_go' then ' - Short go' when 'average' then ' - Average' else ' - Side pot' end), 120),
      c.discipline, c.kind, coalesce((p ->> 'divisions')::int, c.division_count), c.d_split, case when v_as = 'sidepot' then coalesce((p ->> 'fee_cents')::bigint, 0) else 0 end, case when v_as = 'sidepot' then coalesce((p ->> 'office_cents')::bigint, 0) else 0 end,
      coalesce((p ->> 'added_cents')::bigint, 0), c.payback_pct, c.places_paid, c.sort, c.team_event, c.show_on_horsegpt, c.let_ai_use, c.allow_export,
      c.payout_rule_id, c.payout_by, c.gaps, c.added_split, c.unfilled, p_class, v_as, v_share, least(case when v_as in ('next_go', 'short_go') then v_round + 1 else 1 end, 10), nullif(p ->> 'starts_at', '')::timestamptz)
  returning id into v_id;
  if v_as in ('next_go', 'short_go') then
    insert into horsegpt.entries (event_id, class_id, entrant_id, rider_profile_id, rider_name, animal_id, registry_horse_id, horse_name, status, back_number, team_role, notes, from_entry_id)
    select n.event_id, v_id, n.entrant_id, n.rider_profile_id, n.rider_name, n.animal_id, n.registry_horse_id, n.horse_name, n.status, n.back_number, n.team_role, n.notes, n.id
      from horsegpt.entries n
      left join lateral (select rank() over (order by r.time_seconds nulls last, r.score desc nulls last) k, r.entry_id from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.no_time_code is null) f on f.entry_id = n.id
     where n.class_id = p_class and n.status not in ('scratched', 'cancelled') and (v_as = 'next_go' or f.k <= coalesce(v_top, horsegpt.setting_int('producer_short_go_top')));
  end if;
  if v_share > 0 then perform horsegpt.class_flag_rework(p_class); end if;
  return v_id;
end $$;
-- Put entries of a class into one that rides on it, such as a side pot.
create or replace function horsegpt.class_ride_enter(p_class uuid, p_entries uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_n int;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or c.rides_on is null or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  insert into horsegpt.entries (event_id, class_id, entrant_id, rider_profile_id, rider_name, animal_id, registry_horse_id, horse_name, status, back_number, from_entry_id)
  select n.event_id, p_class, n.entrant_id, n.rider_profile_id, n.rider_name, n.animal_id, n.registry_horse_id, n.horse_name, 'entered', n.back_number, n.id
    from horsegpt.entries n where n.id = any (p_entries) and n.class_id = c.rides_on and n.status not in ('scratched', 'cancelled')
     and not exists (select 1 from horsegpt.entries x where x.class_id = p_class and x.status not in ('scratched', 'cancelled')
                       and horsegpt.entry_rider_key(x.rider_profile_id, x.rider_name, x.entrant_id) = horsegpt.entry_rider_key(n.rider_profile_id, n.rider_name, n.entrant_id)
                       and horsegpt.entry_horse_key(x.animal_id, x.registry_horse_id, x.horse_name) = horsegpt.entry_horse_key(n.animal_id, n.registry_horse_id, n.horse_name));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function horsegpt.payout_rule_save(uuid, jsonb, text), horsegpt.entry_rider_key(uuid, text, uuid), horsegpt.entry_horse_key(uuid, text, text), horsegpt.class_live_entries(uuid), horsegpt.class_flag_rework(uuid, boolean), horsegpt.class_change_rework(), horsegpt.entry_runs_follow(), horsegpt.class_payouts_sync(uuid, uuid), horsegpt.class_own_purse(uuid), horsegpt.class_pays(uuid),
  horsegpt.class_payout_plan(uuid, uuid), horsegpt.class_cutoffs(uuid, numeric), horsegpt.class_pull_runs(uuid), horsegpt.class_tie_roll(uuid, text, integer), horsegpt.class_payees_save(uuid, jsonb),
  horsegpt.payout_name_save(uuid, text), horsegpt.class_add_round(uuid, jsonb), horsegpt.class_ride_enter(uuid, uuid[]) from public, anon, authenticated;
grant execute on function horsegpt.payout_rule_save(uuid, jsonb, text), horsegpt.class_payout_plan(uuid, uuid), horsegpt.class_pull_runs(uuid), horsegpt.class_tie_roll(uuid, text, integer), horsegpt.class_payees_save(uuid, jsonb),
  horsegpt.payout_name_save(uuid, text), horsegpt.class_add_round(uuid, jsonb), horsegpt.class_ride_enter(uuid, uuid[]) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('payout_rules', 'id', '{id}', 'event_show', 'payout_rule', null, 'name', null, 'belongs_to', false, true, 'How an association splits a purse, made a node when first looked up'),
  ('class_payees', 'id', '{id}', 'event_show', 'class_payee', null, null, null, 'belongs_to', true, true, 'Who besides the rider is paid from a class, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger payout_rules_node after delete on horsegpt.payout_rules for each row execute function core.sync_node_trigger();
create trigger class_payees_node after delete on horsegpt.class_payees for each row execute function core.sync_node_trigger();
