-- Cattle and stock: more about each animal, the barn team, herds and pens, moves, and members' own list words.
-- Additive. Undo: supabase/undo/UNDO_20261226070100_horsegpt_stock_herds.sql

alter table horsegpt.stock_animals
  add column if not exists barn_id uuid references horsegpt.profiles (id) on delete set null,
  add column if not exists name text check (char_length(btrim(name)) between 1 and 80),
  add column if not exists official_id text check (char_length(btrim(official_id)) between 3 and 40),
  add column if not exists breed text check (char_length(btrim(breed)) between 1 and 60),
  add column if not exists use_other text check (char_length(btrim(use_other)) between 1 and 60),
  add column if not exists sex_other text check (char_length(btrim(sex_other)) between 1 and 60),
  add column if not exists status_label text check (char_length(btrim(status_label)) between 1 and 60),
  add column if not exists status_note text check (char_length(status_note) <= 300),
  add column if not exists sire_id uuid references horsegpt.stock_animals (id) on delete set null,
  add column if not exists dam_id uuid references horsegpt.stock_animals (id) on delete set null,
  add column if not exists sire_name text check (char_length(btrim(sire_name)) between 1 and 80),
  add column if not exists dam_name text check (char_length(btrim(dam_name)) between 1 and 80),
  add column if not exists brand_id uuid references horsegpt.brandbook_marks (id) on delete set null,
  add column if not exists bought_on date,
  add column if not exists bought_from text check (char_length(btrim(bought_from)) between 1 and 120),
  add column if not exists import_ref uuid;
create index if not exists stock_animals_barn_idx on horsegpt.stock_animals (barn_id) where barn_id is not null;
create index if not exists stock_animals_sire_idx on horsegpt.stock_animals (sire_id) where sire_id is not null;
create index if not exists stock_animals_dam_idx on horsegpt.stock_animals (dam_id) where dam_id is not null;
create index if not exists stock_animals_brand_idx on horsegpt.stock_animals (brand_id) where brand_id is not null;
create index if not exists stock_animals_import_idx on horsegpt.stock_animals (import_ref) where import_ref is not null;
create unique index if not exists stock_animals_official_idx on horsegpt.stock_animals (owner_id, lower(btrim(official_id))) where official_id is not null;

-- Who may do what with something kept by p_owner at p_barn. see and log: the barn's team. edit, money and health: those with that right at the barn.
-- Once the owner leaves the barn, the barn's team sees none of it any more.
create or replace function horsegpt.stock_right(p_owner uuid, p_barn uuid, p_need text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and (p_owner = (select auth.uid())
      or (p_barn is not null and horsegpt.flag_on('stock_team')
          and horsegpt.barn_can(p_barn, case when p_need in ('edit', 'money', 'health') then p_need else 'team' end)
          and horsegpt._barn_access(p_owner, p_barn, 'team')));
$$;
create or replace function horsegpt.stock_can(p_stock uuid, p_need text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.stock_animals s where s.id = p_stock and horsegpt.stock_right(s.owner_id, s.barn_id, p_need));
$$;
-- Whatever writes the row: a barn only gets stock from its own team, and parents and brands come from the same owner.
create or replace function horsegpt.stock_animals_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.barn_id is not null and (tg_op = 'INSERT' or new.barn_id is distinct from old.barn_id) and (select auth.uid()) is not null and not horsegpt.barn_can(new.barn_id, 'team') then
    raise exception 'HG_NOT_YOURS' using errcode = '42501';
  end if;
  if (new.sire_id is not null or new.dam_id is not null) and (new.id in (new.sire_id, new.dam_id)
      or exists (select 1 from horsegpt.stock_animals a where a.id in (new.sire_id, new.dam_id) and a.owner_id <> new.owner_id)) then
    raise exception 'HG_BAD_PARENT' using errcode = '22023';
  end if;
  if new.brand_id is not null and exists (select 1 from horsegpt.brandbook_marks b where b.id = new.brand_id and b.owner_id <> new.owner_id) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger stock_animals_guard before insert or update of barn_id, sire_id, dam_id, brand_id, owner_id on horsegpt.stock_animals for each row execute function horsegpt.stock_animals_guard();
create policy stock_animals_team on horsegpt.stock_animals for select to authenticated using (barn_id is not null and horsegpt.stock_right(owner_id, barn_id, 'see'));
create policy stock_use_team on horsegpt.stock_use_log for select to authenticated using (horsegpt.stock_can(stock_id, 'see'));
create policy stock_health_team on horsegpt.stock_health_notes for select to authenticated using (horsegpt.stock_can(stock_id, 'health'));

create table if not exists horsegpt.stock_words (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  list text not null check (list in ('kind', 'use', 'status', 'sex', 'care', 'cost')),
  word text not null check (char_length(btrim(word)) between 1 and 60),
  acts_as text check (acts_as in ('active', 'resting', 'sold', 'retired', 'died')),
  created_at timestamptz not null default now(),
  check ((list = 'status') = (acts_as is not null))
);
create unique index if not exists stock_words_once_idx on horsegpt.stock_words (owner_id, list, lower(btrim(word)));
comment on table horsegpt.stock_words is 'Words a member added to the lists for stock: kinds, uses, statuses, sexes, care and costs. Only they read them.';

create table if not exists horsegpt.stock_herds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  used_for text check (char_length(used_for) <= 60),
  place text check (char_length(place) <= 120),
  head_only integer check (head_only between 0 and 100000),
  target_weight_lb integer check (target_weight_lb between 1 and 4000),
  notes text check (char_length(notes) <= 1000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists stock_herds_name_idx on horsegpt.stock_herds (owner_id, lower(btrim(name))) where archived_at is null;
create index if not exists stock_herds_barn_idx on horsegpt.stock_herds (barn_id) where barn_id is not null;
comment on table horsegpt.stock_herds is 'Herds, sets and pens of stock. head_only counts a herd whose animals are not listed one by one.';

create table if not exists horsegpt.stock_herd_animals (
  id uuid primary key default gen_random_uuid(),
  herd_id uuid not null references horsegpt.stock_herds (id) on delete cascade,
  stock_id uuid not null references horsegpt.stock_animals (id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (herd_id, stock_id)
);
create index if not exists stock_herd_animals_stock_idx on horsegpt.stock_herd_animals (stock_id);
comment on table horsegpt.stock_herd_animals is 'Which animals are in which herd. An animal can be in more than one.';

create table if not exists horsegpt.herd_moves (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  herd_id uuid not null references horsegpt.stock_herds (id) on delete cascade,
  from_place text check (char_length(from_place) <= 120),
  to_place text not null check (char_length(btrim(to_place)) between 1 and 120),
  head integer not null check (head >= 0),
  moved_on date not null,
  moved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists herd_moves_herd_idx on horsegpt.herd_moves (herd_id, moved_on desc);
create index if not exists herd_moves_owner_idx on horsegpt.herd_moves (owner_id);
create index if not exists herd_moves_barn_idx on horsegpt.herd_moves (barn_id) where barn_id is not null;
create index if not exists herd_moves_by_idx on horsegpt.herd_moves (moved_by);
comment on table horsegpt.herd_moves is 'Each time a herd moved to another pasture or pen: when, from where, to where and how many.';

create table if not exists horsegpt.stock_sheet_reads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now()
);
create index if not exists stock_sheet_reads_owner_idx on horsegpt.stock_sheet_reads (owner_id, read_at desc);
comment on table horsegpt.stock_sheet_reads is 'One line for each tally sheet photo a member had read, to keep to the daily limit.';
alter table horsegpt.stock_sheet_reads enable row level security;
alter table horsegpt.stock_sheet_reads force row level security;
create policy stock_sheet_reads_mine on horsegpt.stock_sheet_reads for select to authenticated using (owner_id = (select auth.uid()));
revoke all on horsegpt.stock_sheet_reads from public, anon, authenticated;
grant select on horsegpt.stock_sheet_reads to authenticated;
grant select, insert, update, delete on horsegpt.stock_sheet_reads to service_role;

alter table horsegpt.stock_words enable row level security;
alter table horsegpt.stock_words force row level security;
alter table horsegpt.stock_herds enable row level security;
alter table horsegpt.stock_herds force row level security;
alter table horsegpt.stock_herd_animals enable row level security;
alter table horsegpt.stock_herd_animals force row level security;
alter table horsegpt.herd_moves enable row level security;
alter table horsegpt.herd_moves force row level security;

create policy stock_words_mine on horsegpt.stock_words for select to authenticated using (owner_id = (select auth.uid()));
create policy stock_herds_see on horsegpt.stock_herds for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.stock_right(owner_id, barn_id, 'see'));
create policy stock_herd_animals_see on horsegpt.stock_herd_animals for select to authenticated using (horsegpt.stock_can(stock_id, 'see'));
create policy herd_moves_see on horsegpt.herd_moves for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.stock_right(owner_id, barn_id, 'see'));
revoke all on horsegpt.stock_words, horsegpt.stock_herds, horsegpt.stock_herd_animals, horsegpt.herd_moves from public, anon, authenticated;
grant select on horsegpt.stock_words, horsegpt.stock_herds, horsegpt.stock_herd_animals, horsegpt.herd_moves to authenticated;
grant select, insert, update, delete on horsegpt.stock_words, horsegpt.stock_herds, horsegpt.stock_herd_animals, horsegpt.herd_moves to service_role;

-- ---------- Animals ----------
-- Adds an animal (p_id empty) or saves its details. Someone with the edit right at a barn adds it for the barn's owner.
create or replace function horsegpt.stock_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid()); v_id uuid := p_id; v_owner uuid; v_old_barn uuid; k text;
  v_barn uuid := nullif(p ->> 'barn_id', '')::uuid;
  r horsegpt.stock_animals := jsonb_populate_record(null::horsegpt.stock_animals, p);
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_id is null then
    v_owner := v_me;
    if v_barn is not null then
      if not horsegpt.barn_can(v_barn, 'edit') then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
      select f.owner_id into v_owner from horsegpt.profiles f where f.id = v_barn;
    end if;
    insert into horsegpt.stock_animals (owner_id, tag) values (v_owner, btrim(p ->> 'tag')) returning id into v_id;
  else
    select s.owner_id, s.barn_id into v_owner, v_old_barn from horsegpt.stock_animals s where s.id = p_id for update;
    if not found or not horsegpt.stock_right(v_owner, v_old_barn, 'edit') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    -- Only the owner moves an animal to another barn.
    if v_barn is distinct from v_old_barn and (v_owner <> v_me or (v_barn is not null and not horsegpt.barn_can(v_barn, 'team'))) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  end if;
  foreach k in array array['sire_id', 'dam_id'] loop
    if nullif(p ->> k, '') is not null and (nullif(p ->> k, '')::uuid = v_id or not exists (select 1 from horsegpt.stock_animals a where a.id = nullif(p ->> k, '')::uuid and a.owner_id = v_owner)) then
      raise exception 'HG_BAD_PARENT' using errcode = '22023';
    end if;
  end loop;
  if r.brand_id is not null and not exists (select 1 from horsegpt.brandbook_marks b where b.id = r.brand_id and b.owner_id = v_owner) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.stock_animals s set
    tag = btrim(r.tag), kind = r.kind, kind_other = r.kind_other, use_for = r.use_for, use_other = r.use_other, sex = r.sex, sex_other = r.sex_other, born_on = r.born_on, color = r.color,
    weight_lb = r.weight_lb, notes = r.notes, max_runs_per_day = coalesce(r.max_runs_per_day, horsegpt.setting_int('stock_max_runs')), barn_id = v_barn, name = r.name, official_id = r.official_id, breed = r.breed,
    sire_id = r.sire_id, dam_id = r.dam_id, sire_name = r.sire_name, dam_name = r.dam_name, brand_id = r.brand_id, bought_on = r.bought_on, bought_from = r.bought_from,
    for_sale = case when v_owner = v_me and p ? 'for_sale' and s.status in ('active', 'resting') then coalesce(r.for_sale, false) else s.for_sale end
  where s.id = v_id;
  return v_id;
end $$;

-- Marking an animal sold while medicine is still in it needs p_anyway. Someone who may not see health isn't told about a hold: their screen says it isn't shared.
-- Taking a sold animal back takes its sale price off, so with a price kept it needs the money right too.
create or replace function horsegpt.stock_status_set(p_ids uuid[], p_status text, p_label text, p_on date, p_note text, p_anyway boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_status = 'sold' and p_anyway is not true then
    select count(distinct s.id)::integer into v_n from horsegpt.stock_animals s join horsegpt.stock_care c on c.stock_id = s.id
     where s.id = any (p_ids) and s.status in ('active', 'resting') and c.hold_until >= current_date and horsegpt.stock_right(s.owner_id, s.barn_id, 'edit') and horsegpt.stock_right(s.owner_id, s.barn_id, 'health');
    if v_n > 0 then raise exception 'HG_ON_HOLD: % animals', v_n using errcode = '22023'; end if;
  end if;
  if p_status <> 'sold' and exists (select 1 from horsegpt.stock_animals s join horsegpt.stock_costs c on c.stock_id = s.id and c.money_in
       where s.id = any (p_ids) and s.status = 'sold' and horsegpt.stock_right(s.owner_id, s.barn_id, 'edit') and not horsegpt.stock_right(s.owner_id, s.barn_id, 'money')) then
    raise exception 'HG_SALE_PRICE' using errcode = '42501';
  end if;
  update horsegpt.stock_animals s set status = p_status, status_label = nullif(btrim(p_label), ''), status_on = coalesce(p_on, current_date), status_note = nullif(btrim(p_note), ''),
         for_sale = s.for_sale and p_status in ('active', 'resting')
   where s.id = any (p_ids) and horsegpt.stock_right(s.owner_id, s.barn_id, 'edit');
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  return v_n;
end $$;

-- ---------- Own words ----------
create or replace function horsegpt.stock_word_add(p_list text, p_word text, p_acts_as text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('stock_words:' || v_me::text, 0));
  if (select count(*) from horsegpt.stock_words w where w.owner_id = v_me and w.list = p_list) >= horsegpt.setting_int('stock_own_list_max') then
    raise exception 'HG_LIST_FULL: % words', horsegpt.setting_int('stock_own_list_max') using errcode = '54000';
  end if;
  insert into horsegpt.stock_words (owner_id, list, word, acts_as) values (v_me, p_list, btrim(p_word), p_acts_as)
  on conflict (owner_id, list, lower(btrim(word))) do update set acts_as = excluded.acts_as returning id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.stock_word_remove(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from horsegpt.stock_words where id = p_id and owner_id = (select auth.uid());
$$;

-- ---------- Herds ----------
create or replace function horsegpt.stock_herd_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := p_id; v_owner uuid := v_me; v_barn uuid := nullif(p ->> 'barn_id', '')::uuid; h horsegpt.stock_herds%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_id is null then
    if v_barn is not null then
      if not horsegpt.barn_can(v_barn, 'edit') then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
      select f.owner_id into v_owner from horsegpt.profiles f where f.id = v_barn;
    end if;
    perform pg_advisory_xact_lock(hashtextextended('stock_herds:' || v_owner::text, 0));
    if (select count(*) from horsegpt.stock_herds x where x.owner_id = v_owner and x.archived_at is null) >= horsegpt.setting_int('stock_herds_max') then
      raise exception 'HG_HERDS_FULL: % herds', horsegpt.setting_int('stock_herds_max') using errcode = '54000';
    end if;
    insert into horsegpt.stock_herds (owner_id, barn_id, name, place) values (v_owner, v_barn, btrim(p ->> 'name'), nullif(btrim(p ->> 'place'), '')) returning id into v_id;
  else
    select * into h from horsegpt.stock_herds x where x.id = p_id for update;
    if not found or not horsegpt.stock_right(h.owner_id, h.barn_id, 'edit') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    if v_barn is distinct from h.barn_id and (h.owner_id <> v_me or (v_barn is not null and not horsegpt.barn_can(v_barn, 'team'))) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  end if;
  update horsegpt.stock_herds x set name = btrim(p ->> 'name'), barn_id = v_barn, used_for = nullif(btrim(p ->> 'used_for'), ''), notes = nullif(btrim(p ->> 'notes'), ''),
         head_only = nullif(p ->> 'head_only', '')::integer, target_weight_lb = nullif(p ->> 'target_weight_lb', '')::integer, updated_at = now(),
         archived_at = case when (p ->> 'archived')::boolean then coalesce(x.archived_at, now()) end
   where x.id = v_id;
  return v_id;
end $$;

-- Puts animals in a herd or takes them out. Every animal must belong to the herd's owner.
create or replace function horsegpt.stock_herd_put(p_herd uuid, p_ids uuid[], p_in boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare h horsegpt.stock_herds%rowtype; v_n integer;
begin
  select * into h from horsegpt.stock_herds x where x.id = p_herd;
  if not found or not horsegpt.stock_right(h.owner_id, h.barn_id, 'edit') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_in then
    insert into horsegpt.stock_herd_animals (herd_id, stock_id)
    select p_herd, s.id from horsegpt.stock_animals s where s.id = any (p_ids) and s.owner_id = h.owner_id and horsegpt.stock_right(s.owner_id, s.barn_id, 'edit')
    on conflict (herd_id, stock_id) do nothing;
  else
    delete from horsegpt.stock_herd_animals m where m.herd_id = p_herd and m.stock_id = any (p_ids);
  end if;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.stock_herd_move(p_herd uuid, p_place text, p_on date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare h horsegpt.stock_herds%rowtype; v_id uuid; v_head integer;
begin
  select * into h from horsegpt.stock_herds x where x.id = p_herd for update;
  if not found or not horsegpt.stock_right(h.owner_id, h.barn_id, 'log') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if lower(btrim(p_place)) = lower(coalesce(h.place, '')) then raise exception 'HG_SAME_PLACE' using errcode = '22023'; end if;
  select coalesce(h.head_only, count(*)::integer) into v_head from horsegpt.stock_herd_animals m join horsegpt.stock_animals s on s.id = m.stock_id where m.herd_id = p_herd and s.status in ('active', 'resting');
  insert into horsegpt.herd_moves (owner_id, barn_id, herd_id, from_place, to_place, head, moved_on, moved_by)
  values (h.owner_id, h.barn_id, p_herd, h.place, btrim(p_place), v_head, coalesce(p_on, current_date), (select auth.uid())) returning id into v_id;
  update horsegpt.stock_herds x set place = btrim(p_place), updated_at = now() where x.id = p_herd;
  return v_id;
end $$;

-- ---------- Import ----------
-- Adds many animals at once for the member or a barn. A tag already on the list is left alone and counted as skipped. The same p_ref twice adds nothing twice.
create or replace function horsegpt.stock_import(p_rows jsonb, p_barn uuid, p_herd uuid, p_ref uuid)
returns table (added integer, skipped integer) language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := (select auth.uid()); v_n integer; v_ids uuid[];
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_n := jsonb_array_length(p_rows);
  if v_n = 0 then raise exception 'HG_EMPTY' using errcode = '22023'; end if;
  if v_n > horsegpt.setting_int('stock_import_max') then raise exception 'HG_TOO_MANY: % animals', horsegpt.setting_int('stock_import_max') using errcode = '54000'; end if;
  if p_barn is not null then
    if not horsegpt.barn_can(p_barn, 'edit') then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    select f.owner_id into v_owner from horsegpt.profiles f where f.id = p_barn;
  end if;
  if p_herd is not null and not exists (select 1 from horsegpt.stock_herds h where h.id = p_herd and h.owner_id = v_owner) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.stock_animals s where s.import_ref = p_ref) then return query select 0, v_n; return; end if;
  with src as (
    select distinct on (lower(btrim(r.tag))) r.* from jsonb_populate_recordset(null::horsegpt.stock_animals, p_rows) r where btrim(coalesce(r.tag, '')) <> '' order by lower(btrim(r.tag))
  ), ins as (
    insert into horsegpt.stock_animals (owner_id, barn_id, tag, kind, kind_other, use_for, use_other, sex, sex_other, born_on, color, weight_lb, notes, name, official_id, breed, sire_name, dam_name, max_runs_per_day, import_ref)
    select v_owner, p_barn, btrim(r.tag), coalesce(r.kind, 'cattle'), r.kind_other, r.use_for, r.use_other, r.sex, r.sex_other, r.born_on, r.color, r.weight_lb, r.notes, r.name, r.official_id, r.breed, r.sire_name, r.dam_name,
           coalesce(r.max_runs_per_day, horsegpt.setting_int('stock_max_runs')), p_ref
      from src r on conflict do nothing returning id)
  select array_agg(i.id) into v_ids from ins i;
  if p_herd is not null then insert into horsegpt.stock_herd_animals (herd_id, stock_id) select p_herd, x from unnest(v_ids) x on conflict do nothing; end if;
  return query select coalesce(cardinality(v_ids), 0), v_n - coalesce(cardinality(v_ids), 0);
end $$;

-- Counts one photo against today's limit, or refuses.
create or replace function horsegpt.stock_sheet_read_take()
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_max integer := horsegpt.setting_int('stock_sheet_reads_per_day');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('stock_sheet_reads:' || v_me::text, 0));
  if (select count(*) from horsegpt.stock_sheet_reads r where r.owner_id = v_me and r.read_at > now() - interval '1 day') >= v_max then
    raise exception 'HG_RATE_LIMIT: % photos a day', v_max using errcode = '54000';
  end if;
  insert into horsegpt.stock_sheet_reads (owner_id) values (v_me);
end $$;

revoke all on function horsegpt.stock_sheet_read_take(), horsegpt.stock_animals_guard(), horsegpt.stock_right(uuid, uuid, text), horsegpt.stock_can(uuid, text), horsegpt.stock_save(uuid, jsonb), horsegpt.stock_status_set(uuid[], text, text, date, text, boolean),
  horsegpt.stock_word_add(text, text, text), horsegpt.stock_word_remove(uuid), horsegpt.stock_herd_save(uuid, jsonb), horsegpt.stock_herd_put(uuid, uuid[], boolean),
  horsegpt.stock_herd_move(uuid, text, date), horsegpt.stock_import(jsonb, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.stock_sheet_read_take(), horsegpt.stock_right(uuid, uuid, text), horsegpt.stock_can(uuid, text), horsegpt.stock_save(uuid, jsonb), horsegpt.stock_status_set(uuid[], text, text, date, text, boolean),
  horsegpt.stock_word_add(text, text, text), horsegpt.stock_word_remove(uuid), horsegpt.stock_herd_save(uuid, jsonb), horsegpt.stock_herd_put(uuid, uuid[], boolean),
  horsegpt.stock_herd_move(uuid, text, date), horsegpt.stock_import(jsonb, uuid, uuid, uuid) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('stock_sheet_reads', 'id', '{id}', 'document_artifact', 'stock_sheet_read', null, null, 'owner_id', 'owned_by', true, true, 'A tally sheet photo that was read, made a node when first looked up'),
  ('stock_words', 'id', '{id}', 'document_artifact', 'stock_word', null, null, 'owner_id', 'owned_by', true, true, 'A word a member added to a stock list, made a node when first looked up'),
  ('stock_herds', 'id', '{id}', 'herd_or_lot', 'stock_herd', null, null, 'owner_id', 'owned_by', true, true, 'A herd, set or pen of stock, made a node when first looked up'),
  ('stock_herd_animals', 'id', '{id}', 'herd_or_lot', 'stock_herd_animal', null, null, null, 'belongs_to', true, true, 'An animal in a herd, made a node when first looked up'),
  ('herd_moves', 'id', '{id}', 'herd_or_lot', 'herd_move', null, null, 'owner_id', 'owned_by', true, true, 'A herd moving to another place, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger stock_sheet_reads_node after delete on horsegpt.stock_sheet_reads for each row execute function core.sync_node_trigger();
create trigger stock_words_node after delete on horsegpt.stock_words for each row execute function core.sync_node_trigger();
create trigger stock_herds_node after delete on horsegpt.stock_herds for each row execute function core.sync_node_trigger();
create trigger stock_herd_animals_node after delete on horsegpt.stock_herd_animals for each row execute function core.sync_node_trigger();
create trigger herd_moves_node after delete on horsegpt.herd_moves for each row execute function core.sync_node_trigger();
