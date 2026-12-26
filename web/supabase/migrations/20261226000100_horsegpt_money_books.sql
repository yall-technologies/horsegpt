-- One set of books for a member and one for each barn: categories with tax lines, money in, business share, a locked month, people who may look, and one report.
-- Additive. Undo: supabase/undo/UNDO_20261226000100_horsegpt_money_books.sql

-- ---------- Who may look, who may change ----------
create table if not exists horsegpt.money_viewers (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  viewer_id uuid references auth.users (id) on delete cascade,
  role text not null default 'accountant' check (role in ('accountant', 'lender', 'partner')),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  code_hash text unique,
  code_ends_at timestamptz,
  accepted_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists money_viewers_owner_idx on horsegpt.money_viewers (created_by, barn_id);
create index if not exists money_viewers_barn_idx on horsegpt.money_viewers (barn_id) where barn_id is not null;
create index if not exists money_viewers_viewer_idx on horsegpt.money_viewers (viewer_id) where viewer_id is not null;
comment on table horsegpt.money_viewers is 'People who may look at one set of books, like an accountant or a lender. They never change anything.';

-- Books are one member's own (no barn) or one barn's. A viewer only reads.
create or replace function horsegpt.money_can(p_owner uuid, p_barn uuid, p_write boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and horsegpt.is_member() and (
    (p_barn is null and p_owner = (select auth.uid()))
    or (p_barn is not null and horsegpt.barn_can(p_barn, 'money'))
    or (not p_write and exists (
      select 1 from horsegpt.money_viewers v
       where v.viewer_id = (select auth.uid()) and v.accepted_at is not null and v.ended_at is null
         and ((p_barn is null and v.barn_id is null and v.created_by = p_owner) or (p_barn is not null and v.barn_id = p_barn))
         and (v.barn_id is null or horsegpt._barn_access(v.created_by, v.barn_id, 'money'))
         and not horsegpt.blocked_either(v.created_by))));
$$;

-- A horse a member may put on a money row: one they can see, or one kept at the barn whose books these are.
create or replace function horsegpt.money_horse_ok(p_animal uuid, p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_animal is null or horsegpt.can_view_animal(p_animal)
      or (p_barn is not null and horsegpt.barn_can(p_barn, 'money') and exists (select 1 from horsegpt.barn_horses h where h.barn_id = p_barn and h.animal_id = p_animal));
$$;

-- Who hears about a barn's row: the person who typed it while they still have money access there, or else the barn's owner.
create or replace function horsegpt.money_keeper(p_user uuid, p_barn uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case when p_barn is null or horsegpt._barn_access(p_user, p_barn, 'money') then p_user else (select p.owner_id from horsegpt.profiles p where p.id = p_barn) end;
$$;

-- ---------- Categories ----------
alter table horsegpt.barnledger_categories add column if not exists owner_id uuid references auth.users (id) on delete cascade;
alter table horsegpt.barnledger_categories add column if not exists barn_id uuid references horsegpt.profiles (id) on delete cascade;
alter table horsegpt.barnledger_categories add column if not exists base_kind text not null default 'other';
alter table horsegpt.barnledger_categories add column if not exists tax_line text;
alter table horsegpt.barnledger_categories add column if not exists sort integer not null default 100;
create or replace function horsegpt.money_category_room()
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) < horsegpt.setting_int('money_categories_max') from horsegpt.barnledger_categories c where c.owner_id = (select auth.uid());
$$;
alter table horsegpt.barnledger_categories add constraint barnledger_categories_words check (char_length(btrim(label)) between 1 and 60 and (tax_line is null or tax_line ~ '^[0-9]{1,2}[a-g]?$'));
alter table horsegpt.barnledger_categories add constraint barnledger_categories_base check (kind = 'income' or base_kind in ('vet', 'farrier', 'dental', 'feed', 'supplements', 'bedding', 'board', 'training', 'entries', 'fuel', 'hauling', 'equipment', 'insurance', 'breeding', 'staff', 'other'));
create index if not exists barnledger_categories_owner_idx on horsegpt.barnledger_categories (owner_id) where owner_id is not null;
create index if not exists barnledger_categories_barn_idx on horsegpt.barnledger_categories (barn_id) where barn_id is not null;
-- A member's own category is theirs: everyone reads the shared ones, only its books read the rest.
create policy barnledger_categories_private on horsegpt.barnledger_categories as restrictive for select to authenticated
  using (owner_id is null or horsegpt.money_can(owner_id, barn_id));
create policy barnledger_categories_add on horsegpt.barnledger_categories for insert to authenticated
  with check ((owner_id = (select auth.uid()) and category_key ~ '^m_[0-9a-f-]{36}$' and horsegpt.money_can(owner_id, barn_id, true)
               and horsegpt.money_category_room())
              or (owner_id is null and barn_id is null and (select horsegpt.is_admin())));
create policy barnledger_categories_change on horsegpt.barnledger_categories for update to authenticated
  using ((owner_id is not null and horsegpt.money_can(owner_id, barn_id, true)) or (owner_id is null and (select horsegpt.is_admin())))
  with check ((owner_id is not null and horsegpt.money_can(owner_id, barn_id, true)) or (owner_id is null and (select horsegpt.is_admin())));
grant insert (category_key, label, kind, active, owner_id, barn_id, base_kind, tax_line, sort), update (label, active, base_kind, tax_line, sort) on horsegpt.barnledger_categories to authenticated;
grant select, insert, update, delete on horsegpt.barnledger_categories to service_role;

update horsegpt.barnledger_categories c set base_kind = v.base_kind, tax_line = v.tax_line, sort = v.sort, label = v.label
  from (values ('board', 'other', '8', 10, 'Board'), ('sale', 'other', '2', 40, 'Horse sale'), ('lesson', 'other', '8', 20, 'Lessons'),
               ('feed', 'feed', '16', 10, 'Feed and hay'), ('vet', 'vet', '31', 20, 'Vet'), ('farrier', 'farrier', '32', 30, 'Farrier'), ('mileage', 'hauling', '10', 90, 'Mileage')) v (category_key, base_kind, tax_line, sort, label)
 where c.category_key = v.category_key and c.owner_id is null;
insert into horsegpt.barnledger_categories (category_key, label, kind, base_kind, tax_line, sort) values
  ('dental', 'Dental', 'expense', 'dental', '31', 40), ('supplements', 'Supplements', 'expense', 'supplements', '16', 50), ('bedding', 'Bedding', 'expense', 'bedding', '28', 60),
  ('board_paid', 'Board you pay', 'expense', 'board', '32', 70), ('training', 'Training and lessons', 'expense', 'training', '32', 80), ('entries', 'Entry fees', 'expense', 'entries', '32', 85),
  ('fuel', 'Fuel', 'expense', 'fuel', '19', 88), ('hauling', 'Hauling', 'expense', 'hauling', '18', 92), ('equipment', 'Tack and equipment', 'expense', 'equipment', '28', 100),
  ('insurance', 'Insurance', 'expense', 'insurance', '20', 110), ('breeding', 'Breeding', 'expense', 'breeding', '31', 120), ('staff', 'Crew and labor', 'expense', 'staff', '22', 130),
  ('repairs', 'Repairs and upkeep', 'expense', 'other', '25', 140), ('utilities', 'Utilities', 'expense', 'other', '30', 150), ('rent', 'Land or barn rent', 'expense', 'other', '24b', 160),
  ('loan_interest', 'Loan interest', 'expense', 'other', '21b', 170), ('taxes', 'Taxes and licenses', 'expense', 'other', '29', 180), ('travel', 'Travel and lodging', 'expense', 'other', '32', 190),
  ('fees', 'Memberships and registrations', 'expense', 'other', '32', 200), ('advertising', 'Advertising', 'expense', 'other', '32', 210), ('office', 'Office, phone and bookkeeping', 'expense', 'other', '32', 220),
  ('depreciation', 'Depreciation', 'expense', 'other', '14', 230), ('other', 'Other', 'expense', 'other', '32', 900),
  ('training_income', 'Training fees', 'income', 'other', '8', 30), ('prize', 'Prize money', 'income', 'other', '8', 50), ('stud_fee', 'Stud fees', 'income', 'other', '8', 60),
  ('lease_income', 'Leases', 'income', 'other', '8', 70), ('livestock_resale', 'Sale of horses bought to resell', 'income', 'other', '1b', 80), ('hay_sale', 'Hay and other products', 'income', 'other', '2', 90),
  ('hauling_income', 'Hauling for others', 'income', 'other', '7', 100), ('sponsor', 'Sponsors', 'income', 'other', '8', 110), ('ag_program', 'Farm program payments', 'income', 'other', '4a', 120),
  ('rebilled', 'Costs billed to clients', 'income', 'other', '8', 25), ('insurance_paid', 'Insurance paid to you', 'income', 'other', '8', 130), ('other_income', 'Other money in', 'income', 'other', '8', 900)
on conflict (category_key) do nothing;

-- ---------- Expenses: what they are for tax, where they came from ----------
alter table horsegpt.expenses add column if not exists category_id uuid references horsegpt.barnledger_categories (id) on delete set null;
alter table horsegpt.expenses add column if not exists business_pct smallint not null default 100 check (business_pct between 0 and 100);
alter table horsegpt.expenses add column if not exists paid_how text check (paid_how in ('cash', 'check', 'card', 'transfer', 'wallet', 'other'));
alter table horsegpt.expenses add column if not exists source_table text check (source_table ~ '^[a-z_]{2,60}$');
alter table horsegpt.expenses add column if not exists source_id uuid;
create index if not exists expenses_category_idx on horsegpt.expenses (category_id) where category_id is not null;
create unique index if not exists expenses_source_once on horsegpt.expenses (created_by, source_table, source_id) where source_id is not null;

-- ---------- Money in ----------
alter table horsegpt.barnledger_entries add column if not exists payer text check (char_length(payer) <= 120);
alter table horsegpt.barnledger_entries add column if not exists paid_how text check (paid_how in ('cash', 'check', 'card', 'transfer', 'wallet', 'other'));
alter table horsegpt.barnledger_entries add column if not exists source_table text check (source_table ~ '^[a-z_]{2,60}$');
alter table horsegpt.barnledger_entries add column if not exists source_id uuid;
alter table horsegpt.barnledger_entries add column if not exists updated_at timestamptz not null default now();
create unique index if not exists barnledger_entries_source_once on horsegpt.barnledger_entries (owner_id, source_table, source_id) where source_id is not null;
create index if not exists barnledger_entries_barn_idx on horsegpt.barnledger_entries (barn_uuid, occurred_on) where barn_uuid is not null;
-- A person who may only look reads through the report functions, so somebody else's books never mix into their own screens.
create policy barnledger_entries_books on horsegpt.barnledger_entries for select to authenticated using (barn_uuid is not null and horsegpt.money_can(owner_id, barn_uuid, true));
create policy barnledger_entries_add on horsegpt.barnledger_entries for insert to authenticated
  with check (owner_id = (select auth.uid()) and source_order_id is null and amount_cents > 0 and char_length(coalesce(memo, '')) <= 1000 and horsegpt.money_can(owner_id, barn_uuid, true) and horsegpt.money_horse_ok(horse_uuid, barn_uuid));
create policy barnledger_entries_change on horsegpt.barnledger_entries for update to authenticated
  using (source_order_id is null and horsegpt.money_can(owner_id, barn_uuid, true))
  with check (source_order_id is null and amount_cents > 0 and char_length(coalesce(memo, '')) <= 1000 and horsegpt.money_can(owner_id, barn_uuid, true) and horsegpt.money_horse_ok(horse_uuid, barn_uuid));
create policy barnledger_entries_drop on horsegpt.barnledger_entries for delete to authenticated
  using (source_order_id is null and horsegpt.money_can(owner_id, barn_uuid, true));
grant insert (owner_id, barn_uuid, horse_uuid, category_key, amount_cents, occurred_on, memo, payer, paid_how, source_table, source_id),
      update (barn_uuid, horse_uuid, category_key, amount_cents, occurred_on, memo, payer, paid_how), delete on horsegpt.barnledger_entries to authenticated;
create trigger barnledger_entries_touch before update on horsegpt.barnledger_entries for each row execute function horsegpt.touch_updated_at();

-- The older rule lets a member read every row they typed. A barn's row is the barn's: it stops showing when their money access there stops.
create policy barnledger_entries_in_barn on horsegpt.barnledger_entries as restrictive for select to authenticated
  using (barn_uuid is null or horsegpt.money_can(owner_id, barn_uuid, true) or (select horsegpt.is_admin()));
create or replace function horsegpt.lane4_barn_pnl(p_owner uuid, p_from date, p_to date)
returns table (horse_uuid uuid, income_cents bigint, expense_cents bigint) language sql stable security definer set search_path to '' as $function$
  select e.horse_uuid,
         coalesce(sum(case when c.kind = 'income' then e.amount_cents else 0 end), 0),
         coalesce(sum(case when c.kind = 'expense' then e.amount_cents else 0 end), 0)
    from horsegpt.barnledger_entries e
    join horsegpt.barnledger_categories c on c.category_key = e.category_key
   where e.owner_id = p_owner and horsegpt.is_self_or_admin(p_owner)
     and (e.barn_uuid is null or horsegpt.money_can(e.owner_id, e.barn_uuid, true) or horsegpt.is_admin())
     and e.occurred_on between p_from and p_to
   group by e.horse_uuid;
$function$;
create or replace function horsegpt.lane4_tax_package(p_owner uuid, p_year integer)
returns table (category_key text, amount_cents bigint, disclaimer text) language sql stable security definer set search_path to '' as $function$
  select e.category_key, coalesce(sum(e.amount_cents), 0),
         'tax helper is not tax advice'::text
    from horsegpt.barnledger_entries e
   where e.owner_id = p_owner and horsegpt.is_self_or_admin(p_owner)
     and (e.barn_uuid is null or horsegpt.money_can(e.owner_id, e.barn_uuid, true) or horsegpt.is_admin())
     and extract(year from e.occurred_on) = p_year
   group by e.category_key;
$function$;

-- A row can only carry a shared category or one of the same books, so nobody reads the name of somebody else's.
create or replace function horsegpt.money_category_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare n jsonb := to_jsonb(new); o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  v_barn uuid := coalesce(n ->> 'barn_id', n ->> 'barn_uuid')::uuid; v_own uuid := coalesce(n ->> 'created_by', n ->> 'owner_id')::uuid;
begin
  if (select auth.uid()) is null or pg_trigger_depth() > 1 or coalesce(n ->> 'category_id', n ->> 'category_key') is null then return new; end if;
  if o is not null and o ->> 'category_id' is not distinct from n ->> 'category_id' and o ->> 'category_key' is not distinct from n ->> 'category_key'
     and coalesce(o ->> 'barn_id', o ->> 'barn_uuid') is not distinct from v_barn::text then return new; end if;
  if not exists (select 1 from horsegpt.barnledger_categories c where (c.id = (n ->> 'category_id')::uuid or c.category_key = n ->> 'category_key')
                  and (c.owner_id is null or (v_barn is null and c.barn_id is null and c.owner_id = v_own) or (v_barn is not null and c.barn_id = v_barn))) then
    raise exception 'HG_NOT_FOUND: that category is not in these books. Pick another' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger expenses_category before insert or update of category_id, barn_id on horsegpt.expenses for each row execute function horsegpt.money_category_guard();
create trigger barnledger_entries_category before insert or update of category_key, barn_uuid on horsegpt.barnledger_entries for each row execute function horsegpt.money_category_guard();

-- ---------- Close a month ----------
create table if not exists horsegpt.money_locks (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  through_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists money_locks_own_once on horsegpt.money_locks (created_by) where barn_id is null;
create unique index if not exists money_locks_barn_once on horsegpt.money_locks (barn_id) where barn_id is not null;
comment on table horsegpt.money_locks is 'The day each set of books is closed through. Nothing on or before it can change until it is opened again.';

create or replace function horsegpt.money_locked(p_owner uuid, p_barn uuid, p_on date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.money_locks l where p_on <= l.through_on
                  and ((p_barn is null and l.barn_id is null and l.created_by = p_owner) or (p_barn is not null and l.barn_id = p_barn)));
$$;

-- Runs for a person changing their books. Closing an account or a horse leaving (a change made by another change) is let through.
create or replace function horsegpt.money_lock_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end; n jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  k_day text := case when tg_table_name = 'expenses' then 'spent_on' else 'occurred_on' end;
  k_own text := case when tg_table_name = 'expenses' then 'created_by' else 'owner_id' end;
  k_barn text := case when tg_table_name = 'expenses' then 'barn_id' else 'barn_uuid' end;
begin
  if (select auth.uid()) is null or pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' and o ->> k_day = n ->> k_day and o ->> 'amount_cents' = n ->> 'amount_cents' and o ->> k_barn is not distinct from n ->> k_barn
     and o ->> 'category_id' is not distinct from n ->> 'category_id' and o ->> 'category_key' is not distinct from n ->> 'category_key'
     and o ->> 'kind' is not distinct from n ->> 'kind' and o ->> 'business_pct' is not distinct from n ->> 'business_pct' then return new; end if;
  if (o is not null and horsegpt.money_locked((o ->> k_own)::uuid, (o ->> k_barn)::uuid, (o ->> k_day)::date))
     or (n is not null and horsegpt.money_locked((n ->> k_own)::uuid, (n ->> k_barn)::uuid, (n ->> k_day)::date)) then
    raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023';
  end if;
  return coalesce(new, old);
end $$;
create trigger expenses_lock before insert or update or delete on horsegpt.expenses for each row execute function horsegpt.money_lock_guard();
create trigger barnledger_entries_lock before insert or update or delete on horsegpt.barnledger_entries for each row execute function horsegpt.money_lock_guard();

-- A shared bill's parts belong to the bill's day.
create or replace function horsegpt.money_split_lock_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e horsegpt.expenses%rowtype;
begin
  if (select auth.uid()) is null or pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  -- Two copies of a horse put together: the split follows the horse, and no amount changes.
  if tg_op = 'UPDATE' and current_setting('horsegpt.merging', true) = 'on' then
    if new.expense_id = old.expense_id and new.amount_cents = old.amount_cents then return new; end if;
  end if;
  select * into e from horsegpt.expenses x where x.id = coalesce(new.expense_id, old.expense_id);
  if found and horsegpt.money_locked(e.created_by, e.barn_id, e.spent_on) then
    raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023';
  end if;
  return coalesce(new, old);
end $$;
create trigger expense_splits_lock before insert or update or delete on horsegpt.expense_splits for each row execute function horsegpt.money_split_lock_guard();

-- A person can only put a horse on a cost when they can see that horse or keep it at that barn. A horse already on the row stays.
create or replace function horsegpt.money_horse_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_barn uuid;
begin
  if (select auth.uid()) is null or pg_trigger_depth() > 1 or new.animal_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.animal_id is not distinct from old.animal_id then return new; end if;
  if tg_table_name = 'expenses' then v_barn := (to_jsonb(new) ->> 'barn_id')::uuid;
  else select x.barn_id into v_barn from horsegpt.expenses x where x.id = (to_jsonb(new) ->> 'expense_id')::uuid; end if;
  if not horsegpt.money_horse_ok(new.animal_id, v_barn) then
    raise exception 'HG_NOT_FOUND: that horse is not yours to pick' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger expenses_horse before insert or update of animal_id on horsegpt.expenses for each row execute function horsegpt.money_horse_guard();
create trigger expense_splits_horse before insert or update of animal_id on horsegpt.expense_splits for each row execute function horsegpt.money_horse_guard();

create or replace function horsegpt.money_close(p_barn uuid, p_through date)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.money_can(v_me, p_barn, true) then raise exception 'HG_NOT_ALLOWED: closing a month needs money access' using errcode = '42501'; end if;
  if p_through is null then
    delete from horsegpt.money_locks l where (p_barn is null and l.barn_id is null and l.created_by = v_me) or (p_barn is not null and l.barn_id = p_barn);
    return;
  end if;
  if p_through >= current_date then raise exception 'HG_TOO_SOON: only days that are over can be closed' using errcode = '22023'; end if;
  update horsegpt.money_locks l set through_on = p_through, updated_at = now()
   where (p_barn is null and l.barn_id is null and l.created_by = v_me) or (p_barn is not null and l.barn_id = p_barn);
  if not found then insert into horsegpt.money_locks (created_by, barn_id, through_on) values (v_me, p_barn, p_through); end if;
end $$;

-- ---------- Let an accountant or a lender look ----------
create or replace function horsegpt.money_viewer_code(p_barn uuid, p_role text, p_label text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not horsegpt.flag_on('money_viewers') then raise exception 'HG_OFF: sharing the books is switched off' using errcode = '22023'; end if;
  if not horsegpt.money_can(v_me, p_barn, true) then raise exception 'HG_NOT_ALLOWED: sharing the books needs money access' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.money_viewers v where v.ended_at is null and v.barn_id is not distinct from p_barn and (p_barn is not null or v.created_by = v_me))
     >= horsegpt.setting_int('money_viewers_max') then
    raise exception 'HG_VIEWERS_FULL: % people can look at one set of books. Take one off first', horsegpt.setting_int('money_viewers_max') using errcode = '22023';
  end if;
  insert into horsegpt.money_viewers (created_by, barn_id, role, label, code_hash, code_ends_at)
  values (v_me, p_barn, p_role, btrim(p_label), encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), now() + make_interval(days => horsegpt.setting_int('money_view_code_days')));
  return v_code;
end $$;

create or replace function horsegpt.money_viewer_accept(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v horsegpt.money_viewers%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v from horsegpt.money_viewers where code_hash = encode(sha256(convert_to(btrim(coalesce(p_code, '')), 'UTF8')), 'hex') for update;
  if not found or v.ended_at is not null or v.accepted_at is not null or v.code_ends_at < now() or horsegpt.blocked_either(v.created_by) then
    raise exception 'HG_BAD_CODE: that code was used or ran out. Ask for a new one' using errcode = '22023';
  end if;
  if not horsegpt.flag_on('money_viewers') then raise exception 'HG_OFF: sharing the books is switched off' using errcode = '22023'; end if;
  if v.created_by = v_me then raise exception 'HG_OWN_CODE: this code is for somebody else. Send it to them' using errcode = '22023'; end if;
  update horsegpt.money_viewers set viewer_id = v_me, accepted_at = now(), code_hash = null where id = v.id;
  perform horsegpt.notify(v.created_by, 'comments', 'books_opened', horsegpt.display_name(v_me) || ' can now look at your books', null, '/money/share', v_me, 'money_viewer', v.id);
  return v.id;
end $$;

-- Either side can end it: the books' owner or the person looking.
create or replace function horsegpt.money_viewer_end(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.money_viewers v set ended_at = now(), code_hash = null
   where v.id = p_id and v.ended_at is null and (v.viewer_id = (select auth.uid()) or horsegpt.money_can(v.created_by, v.barn_id, true));
  if not found then raise exception 'HG_NOT_FOUND: that is already off' using errcode = '22023'; end if;
end $$;

-- Every set of books the member may open: their own, their barns' and the ones shared with them.
create or replace function horsegpt.money_my_books()
returns table (owner_id uuid, barn_id uuid, name text, can_change boolean, role text, share_id uuid, closed_through date)
language sql stable security definer set search_path = '' as $$
  select b.owner_id, b.barn_id, b.name, b.can_change, b.role, b.share_id,
         (select l.through_on from horsegpt.money_locks l where (b.barn_id is null and l.barn_id is null and l.created_by = b.owner_id) or (b.barn_id is not null and l.barn_id = b.barn_id))
  from (
    select (select auth.uid()) owner_id, null::uuid barn_id, 'My own books' name, true can_change, 'owner' role, null::uuid share_id, 0 n where horsegpt.is_member()
    union all
    select (select auth.uid()), m.barn_id, m.name, true, m.my_role, null, 1 from horsegpt.my_barns() m where m.can_see_money and horsegpt.barn_can(m.barn_id, 'money')
    union all
    select v.created_by, v.barn_id, coalesce((select p.name from horsegpt.profiles p where p.id = v.barn_id), horsegpt.display_name(v.created_by)), false, v.role, v.id, 2
      from horsegpt.money_viewers v where v.viewer_id = (select auth.uid()) and v.accepted_at is not null and v.ended_at is null and horsegpt.money_can(v.created_by, v.barn_id)) b
  order by b.n, b.name;
$$;

alter table horsegpt.money_viewers enable row level security;
alter table horsegpt.money_viewers force row level security;
alter table horsegpt.money_locks enable row level security;
alter table horsegpt.money_locks force row level security;
create policy money_viewers_read on horsegpt.money_viewers for select to authenticated
  using (viewer_id = (select auth.uid()) or horsegpt.money_can(created_by, barn_id, true));
create policy money_locks_read on horsegpt.money_locks for select to authenticated using (horsegpt.money_can(created_by, barn_id));
revoke all on horsegpt.money_viewers, horsegpt.money_locks from public, anon, authenticated;
grant select (id, created_by, barn_id, viewer_id, role, label, code_ends_at, accepted_at, ended_at, created_at) on horsegpt.money_viewers to authenticated;
grant select on horsegpt.money_locks to authenticated;
grant select, insert, update, delete on horsegpt.money_viewers, horsegpt.money_locks to service_role;

revoke all on function horsegpt.money_keeper(uuid, uuid), horsegpt.money_category_guard(), horsegpt.money_can(uuid, uuid, boolean), horsegpt.money_horse_ok(uuid, uuid), horsegpt.money_category_room(), horsegpt.money_locked(uuid, uuid, date), horsegpt.money_lock_guard(), horsegpt.money_split_lock_guard(), horsegpt.money_horse_guard(), horsegpt.money_close(uuid, date),
  horsegpt.money_viewer_code(uuid, text, text), horsegpt.money_viewer_accept(text), horsegpt.money_viewer_end(uuid), horsegpt.money_my_books() from public, anon, authenticated;
grant execute on function horsegpt.money_can(uuid, uuid, boolean), horsegpt.money_horse_ok(uuid, uuid), horsegpt.money_category_room(), horsegpt.money_close(uuid, date), horsegpt.money_viewer_code(uuid, text, text), horsegpt.money_viewer_accept(text),
  horsegpt.money_viewer_end(uuid), horsegpt.money_my_books() to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('money_viewers', 'id', '{id}', 'financial_ledger_entry', 'money_viewer', null, null, 'created_by', 'belongs_to', true, true, 'A person who may look at a set of books, made a node when first looked up'),
  ('money_locks', 'id', '{id}', 'financial_ledger_entry', 'money_lock', null, null, 'created_by', 'belongs_to', true, true, 'The day a set of books is closed through, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger money_viewers_node after delete on horsegpt.money_viewers for each row execute function core.sync_node_trigger();
create trigger money_locks_node after delete on horsegpt.money_locks for each row execute function core.sync_node_trigger();
