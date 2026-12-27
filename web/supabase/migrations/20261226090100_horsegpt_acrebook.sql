-- AcreBook: land facts, leases with a rent schedule, tax and exemption dates, what land is worth, and photos from above.

alter table horsegpt.acrebook_parcels add column farm_id uuid references horsegpt.profiles(id) on delete set null;

create index acrebook_parcels_farm_id_idx on horsegpt.acrebook_parcels (farm_id);

alter table horsegpt.acrebook_parcels add column acres numeric check (acres between 0 and 10000000);

alter table horsegpt.acrebook_parcels add column parcel_number text check (char_length(parcel_number) <= 80);

alter table horsegpt.acrebook_parcels add column county text check (char_length(county) <= 80);

alter table horsegpt.acrebook_parcels add column state text check (state ~ '^[A-Z]{2}$');

alter table horsegpt.acrebook_parcels add column address text check (char_length(address) <= 200);

alter table horsegpt.acrebook_parcels add column land_use text check (land_use in ('pasture', 'hay', 'crop', 'timber', 'homesite', 'arena', 'mixed'));

alter table horsegpt.acrebook_parcels add column owner_name text check (char_length(owner_name) <= 160);

alter table horsegpt.acrebook_parcels add column owner_contact text check (char_length(owner_contact) <= 300);

alter table horsegpt.acrebook_parcels add column owner_source text check (char_length(owner_source) <= 160);

alter table horsegpt.acrebook_parcels add column owner_source_url text check (owner_source_url ~ '^https://[^ ]+$' and char_length(owner_source_url) <= 500);

alter table horsegpt.acrebook_parcels add column owner_checked_on date;

alter table horsegpt.acrebook_parcels add column notes text check (char_length(notes) <= 2000);

alter table horsegpt.acrebook_parcels add column updated_at timestamptz not null default now();

create trigger acrebook_parcels_guard before insert or update on horsegpt.acrebook_parcels for each row execute function horsegpt.land_row_guard('acrebook_rows_per_day');

create policy acrebook_parcels_farm_see on horsegpt.acrebook_parcels for select to authenticated using (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'team'));

create policy acrebook_parcels_farm_change on horsegpt.acrebook_parcels for update to authenticated using (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'edit')) with check (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'edit'));

create function horsegpt.acre_can(p_parcel uuid, p_need text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.acrebook_parcels p where p.id = p_parcel and horsegpt.land_can(p.owner_id, p.farm_id, p_need));
$$;
revoke all on function horsegpt.acre_can(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.acre_can(uuid, text) to authenticated, service_role;

create table horsegpt.acrebook_leases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parcel_id uuid not null references horsegpt.acrebook_parcels(id) on delete cascade,
  side text not null default 'out' check (side in ('out', 'in')),
  lease_use text not null default 'grazing' check (lease_use in ('grazing', 'hay', 'hunting', 'crop', 'arena', 'house', 'other')),
  other_name text not null check (char_length(btrim(other_name)) between 1 and 160),
  other_contact text check (char_length(other_contact) <= 300),
  starts_on date not null,
  ends_on date check (ends_on >= starts_on),
  rent_cents bigint check (rent_cents between 0 and 100000000000),
  rent_every text not null default 'year' check (rent_every in ('month', 'quarter', 'year', 'once')),
  rent_basis text not null default 'flat' check (rent_basis in ('flat', 'acre', 'head')),
  units numeric check (units between 0 and 1000000),
  terms text check (char_length(terms) <= 4000),
  renew_by date,
  renew_done_at timestamptz,
  status text not null default 'active' check (status in ('active', 'ended')),
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index acrebook_leases_owner_idx on horsegpt.acrebook_leases (owner_id);

create index acrebook_leases_parcel_id_idx on horsegpt.acrebook_leases (parcel_id);

alter table horsegpt.acrebook_leases enable row level security;
alter table horsegpt.acrebook_leases force row level security;

create policy acrebook_leases_see on horsegpt.acrebook_leases for select to authenticated using (horsegpt.acre_can(parcel_id, 'money'));

create policy acrebook_leases_add on horsegpt.acrebook_leases for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.acre_can(parcel_id, 'money'));

create policy acrebook_leases_change on horsegpt.acrebook_leases for update to authenticated using (horsegpt.acre_can(parcel_id, 'money')) with check (horsegpt.acre_can(parcel_id, 'money'));

create policy acrebook_leases_remove on horsegpt.acrebook_leases for delete to authenticated using (horsegpt.acre_can(parcel_id, 'money'));

revoke all on horsegpt.acrebook_leases from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.acrebook_leases to authenticated;
grant all on horsegpt.acrebook_leases to service_role;

create trigger acrebook_leases_guard before insert or update on horsegpt.acrebook_leases for each row execute function horsegpt.land_row_guard('acrebook_rows_per_day');

create trigger acrebook_leases_node after delete on horsegpt.acrebook_leases for each row execute function core.sync_node_trigger();

create table horsegpt.acrebook_rents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lease_id uuid not null references horsegpt.acrebook_leases(id) on delete cascade,
  parcel_id uuid not null references horsegpt.acrebook_parcels(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 200),
  due_on date not null,
  amount_cents bigint check (amount_cents between 0 and 100000000000) not null,
  paid_cents bigint check (paid_cents between 0 and 100000000000),
  paid_on date,
  paid_how text not null default '' check (paid_how in ('', 'cash', 'check', 'transfer', 'card', 'trade', 'other')),
  note text check (char_length(note) <= 500),
  expense_id uuid references horsegpt.expenses(id) on delete set null,
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  unique (lease_id, due_on),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index acrebook_rents_owner_idx on horsegpt.acrebook_rents (owner_id);

create index acrebook_rents_lease_id_idx on horsegpt.acrebook_rents (lease_id);

create index acrebook_rents_parcel_id_idx on horsegpt.acrebook_rents (parcel_id);

create index acrebook_rents_expense_id_idx on horsegpt.acrebook_rents (expense_id);

alter table horsegpt.acrebook_rents enable row level security;
alter table horsegpt.acrebook_rents force row level security;

create policy acrebook_rents_see on horsegpt.acrebook_rents for select to authenticated using (horsegpt.acre_can(parcel_id, 'money'));

create policy acrebook_rents_add on horsegpt.acrebook_rents for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.acre_can(parcel_id, 'money') and exists (select 1 from horsegpt.acrebook_leases l where l.id = lease_id and l.parcel_id = acrebook_rents.parcel_id));

create policy acrebook_rents_change on horsegpt.acrebook_rents for update to authenticated using (horsegpt.acre_can(parcel_id, 'money') and exists (select 1 from horsegpt.acrebook_leases l where l.id = lease_id and l.parcel_id = acrebook_rents.parcel_id)) with check (horsegpt.acre_can(parcel_id, 'money') and exists (select 1 from horsegpt.acrebook_leases l where l.id = lease_id and l.parcel_id = acrebook_rents.parcel_id));

create policy acrebook_rents_remove on horsegpt.acrebook_rents for delete to authenticated using (horsegpt.acre_can(parcel_id, 'money') and exists (select 1 from horsegpt.acrebook_leases l where l.id = lease_id and l.parcel_id = acrebook_rents.parcel_id));

revoke all on horsegpt.acrebook_rents from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.acrebook_rents to authenticated;
grant all on horsegpt.acrebook_rents to service_role;

create trigger acrebook_rents_guard before insert or update on horsegpt.acrebook_rents for each row execute function horsegpt.land_row_guard('');

create trigger acrebook_rents_node after delete on horsegpt.acrebook_rents for each row execute function core.sync_node_trigger();

create table horsegpt.acrebook_dates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parcel_id uuid not null references horsegpt.acrebook_parcels(id) on delete cascade,
  kind text not null default 'property_tax' check (kind in ('property_tax', 'ag_exemption', 'assessment', 'insurance', 'permit', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  due_on date not null,
  amount_cents bigint check (amount_cents between 0 and 100000000000),
  every_year boolean not null default false,
  done_at timestamptz,
  last_done_on date,
  notes text check (char_length(notes) <= 1000),
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index acrebook_dates_owner_idx on horsegpt.acrebook_dates (owner_id);

create index acrebook_dates_parcel_id_idx on horsegpt.acrebook_dates (parcel_id);

alter table horsegpt.acrebook_dates enable row level security;
alter table horsegpt.acrebook_dates force row level security;

-- A date with an amount on it is money, so only people who handle the farm's money see it.

create policy acrebook_dates_see on horsegpt.acrebook_dates for select to authenticated using (horsegpt.acre_can(parcel_id, 'team') and (amount_cents is null or horsegpt.acre_can(parcel_id, 'money')));

create policy acrebook_dates_add on horsegpt.acrebook_dates for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.acre_can(parcel_id, 'edit') and (amount_cents is null or horsegpt.acre_can(parcel_id, 'money')));

create policy acrebook_dates_change on horsegpt.acrebook_dates for update to authenticated using (horsegpt.acre_can(parcel_id, 'edit') and (amount_cents is null or horsegpt.acre_can(parcel_id, 'money'))) with check (horsegpt.acre_can(parcel_id, 'edit') and (amount_cents is null or horsegpt.acre_can(parcel_id, 'money')));

create policy acrebook_dates_remove on horsegpt.acrebook_dates for delete to authenticated using (horsegpt.acre_can(parcel_id, 'edit') and (amount_cents is null or horsegpt.acre_can(parcel_id, 'money')));

revoke all on horsegpt.acrebook_dates from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.acrebook_dates to authenticated;
grant all on horsegpt.acrebook_dates to service_role;

create trigger acrebook_dates_guard before insert or update on horsegpt.acrebook_dates for each row execute function horsegpt.land_row_guard('acrebook_rows_per_day');

create trigger acrebook_dates_node after delete on horsegpt.acrebook_dates for each row execute function core.sync_node_trigger();

create table horsegpt.acrebook_values (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parcel_id uuid not null references horsegpt.acrebook_parcels(id) on delete cascade,
  kind text not null default 'sale_nearby' check (kind in ('mine', 'assessed', 'appraisal', 'sale_nearby')),
  label text not null check (char_length(btrim(label)) between 1 and 160),
  valued_on date not null,
  amount_cents bigint check (amount_cents between 0 and 100000000000) not null,
  acres numeric check (acres between 0 and 10000000),
  source text check (char_length(source) <= 160),
  source_url text check (source_url ~ '^https://[^ ]+$' and char_length(source_url) <= 500),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index acrebook_values_owner_idx on horsegpt.acrebook_values (owner_id);

create index acrebook_values_parcel_id_idx on horsegpt.acrebook_values (parcel_id);

alter table horsegpt.acrebook_values enable row level security;
alter table horsegpt.acrebook_values force row level security;

create policy acrebook_values_see on horsegpt.acrebook_values for select to authenticated using (horsegpt.acre_can(parcel_id, 'money'));

create policy acrebook_values_add on horsegpt.acrebook_values for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.acre_can(parcel_id, 'money'));

create policy acrebook_values_change on horsegpt.acrebook_values for update to authenticated using (horsegpt.acre_can(parcel_id, 'money')) with check (horsegpt.acre_can(parcel_id, 'money'));

create policy acrebook_values_remove on horsegpt.acrebook_values for delete to authenticated using (horsegpt.acre_can(parcel_id, 'money'));

revoke all on horsegpt.acrebook_values from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.acrebook_values to authenticated;
grant all on horsegpt.acrebook_values to service_role;

create trigger acrebook_values_guard before insert or update on horsegpt.acrebook_values for each row execute function horsegpt.land_row_guard('acrebook_rows_per_day');

create trigger acrebook_values_node after delete on horsegpt.acrebook_values for each row execute function core.sync_node_trigger();

create table horsegpt.acrebook_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parcel_id uuid not null references horsegpt.acrebook_parcels(id) on delete cascade,
  kind text not null default 'drone' check (kind in ('drone', 'satellite', 'ground', 'document')),
  caption text check (char_length(caption) <= 200),
  taken_on date,
  file_path text not null check (char_length(file_path) <= 300),
  corners jsonb check (corners is null or (jsonb_typeof(corners) = 'array' and jsonb_array_length(corners) = 4)),
  constraint acrebook_photos_own_folder check (file_path like owner_id::text || '/land/%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index acrebook_photos_owner_idx on horsegpt.acrebook_photos (owner_id);

create index acrebook_photos_parcel_id_idx on horsegpt.acrebook_photos (parcel_id);

alter table horsegpt.acrebook_photos enable row level security;
alter table horsegpt.acrebook_photos force row level security;

create policy acrebook_photos_see on horsegpt.acrebook_photos for select to authenticated using (horsegpt.acre_can(parcel_id, 'team'));

create policy acrebook_photos_add on horsegpt.acrebook_photos for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.acre_can(parcel_id, 'edit'));

create policy acrebook_photos_change on horsegpt.acrebook_photos for update to authenticated using (horsegpt.acre_can(parcel_id, 'edit')) with check (horsegpt.acre_can(parcel_id, 'edit'));

create policy acrebook_photos_remove on horsegpt.acrebook_photos for delete to authenticated using (horsegpt.acre_can(parcel_id, 'edit'));

revoke all on horsegpt.acrebook_photos from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.acrebook_photos to authenticated;
grant all on horsegpt.acrebook_photos to service_role;

create trigger acrebook_photos_guard before insert or update on horsegpt.acrebook_photos for each row execute function horsegpt.land_row_guard('acrebook_rows_per_day');

create trigger acrebook_photos_node after delete on horsegpt.acrebook_photos for each row execute function core.sync_node_trigger();

create trigger acrebook_dates_due after insert or update or delete on horsegpt.acrebook_dates for each row execute function horsegpt.land_due_sync('title', 'due_on', 'done_at', 'barn', 'private', '');

create trigger acrebook_leases_due after insert or update or delete on horsegpt.acrebook_leases for each row execute function horsegpt.land_due_sync('other_name', 'renew_by', 'renew_done_at', 'money', 'private', 'Lease ends soon:');

create trigger acrebook_rents_due after insert or update or delete on horsegpt.acrebook_rents for each row execute function horsegpt.land_due_sync('label', 'due_on', 'paid_on', 'money', 'private', '');

-- A date that is taken care of: one that comes every year moves to its next year, however late it was done.

create function horsegpt.acre_date_done(p_date uuid) returns date language plpgsql volatile security invoker set search_path = '' as $$
declare v_next date;
begin
  update horsegpt.acrebook_dates d set last_done_on = (now() at time zone d.tz)::date, done_at = case when d.every_year then null else now() end,
         due_on = case when d.every_year then (d.due_on + make_interval(years => greatest(1, extract(year from age((now() at time zone d.tz)::date, d.due_on))::integer + 1)))::date else d.due_on end
   where d.id = p_date and d.done_at is null returning case when d.every_year then d.due_on end into v_next;
  if not found then raise exception 'HG_NOT_FOUND: date' using errcode = '22023'; end if;
  return v_next;
end;
$$;
revoke all on function horsegpt.acre_date_done(uuid) from public, anon, authenticated;
grant execute on function horsegpt.acre_date_done(uuid) to authenticated, service_role;

-- Anyone can make a calendar item that names any row, so ticking one off changes the row only when the member ticking it may change that row by the app's own rule.

create function horsegpt.acre_calendar_done() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if new.source_table = 'acrebook_dates' then
    perform horsegpt.acre_date_done(d.id) from horsegpt.acrebook_dates d where d.id = new.source_id and d.done_at is null
       and horsegpt.acre_can(d.parcel_id, 'edit') and (d.amount_cents is null or horsegpt.acre_can(d.parcel_id, 'money'));
  elsif new.source_table = 'acrebook_leases' then
    update horsegpt.acrebook_leases set renew_done_at = now() where id = new.source_id and horsegpt.acre_can(parcel_id, 'money');
  else
    update horsegpt.acrebook_rents set paid_on = (now() at time zone tz)::date, paid_cents = coalesce(paid_cents, amount_cents) where id = new.source_id and paid_on is null and horsegpt.acre_can(parcel_id, 'money');
  end if;
  return null;
end;
$$;
revoke all on function horsegpt.acre_calendar_done() from public, anon, authenticated;

create trigger acre_calendar_done after update of status on horsegpt.calendar_events for each row
  when (new.status = 'done' and old.status = 'open' and new.source_table in ('acrebook_dates', 'acrebook_leases', 'acrebook_rents')) execute function horsegpt.acre_calendar_done();

-- Members can't read Admin's settings themselves, so this hands over the one number the rent dates need.

create function horsegpt.acre_rents_ahead() returns integer language sql stable security definer set search_path = '' as $$
  select horsegpt.setting_int('acrebook_rents_ahead');
$$;
revoke all on function horsegpt.acre_rents_ahead() from public, anon, authenticated;
grant execute on function horsegpt.acre_rents_ahead() to authenticated, service_role;

-- Writes the rent dates a lease still owes, up to the number Admin allows ahead. A lease that began long ago starts from last month, not from its first year. Paid rows are never touched; unpaid ones after today follow the lease.

create function horsegpt.acre_rent_schedule(p_lease uuid) returns integer language plpgsql volatile security invoker set search_path = '' as $$
declare l horsegpt.acrebook_leases; v_step interval; v_due date; v_cents bigint; v_ahead integer := horsegpt.acre_rents_ahead(); v_n integer := 0; v_name text; i integer := 0;
begin
  select * into l from horsegpt.acrebook_leases where id = p_lease;
  if not found then raise exception 'HG_NOT_FOUND: lease' using errcode = '22023'; end if;
  delete from horsegpt.acrebook_rents where lease_id = l.id and paid_on is null and due_on >= current_date;
  if l.status <> 'active' or coalesce(l.rent_cents, 0) = 0 then return 0; end if;
  v_cents := round(l.rent_cents * case when l.rent_basis = 'flat' then 1 else coalesce(l.units, 1) end);
  v_step := case l.rent_every when 'month' then interval '1 month' when 'quarter' then interval '3 months' else interval '1 year' end;
  select p.parcel_label into v_name from horsegpt.acrebook_parcels p where p.id = l.parcel_id;
  loop
    v_due := (l.starts_on + v_step * i)::date;
    exit when v_n >= v_ahead or (l.ends_on is not null and v_due > l.ends_on) or (l.rent_every = 'once' and i > 0);
    if v_due >= current_date - interval '1 month' or l.rent_every = 'once' then
      insert into horsegpt.acrebook_rents (lease_id, parcel_id, label, due_on, amount_cents, tz)
      values (l.id, l.parcel_id, left(case when l.side = 'in' then 'Pay land rent: ' else 'Land rent due from ' end || case when l.side = 'in' then coalesce(v_name, l.other_name) else l.other_name end, 200), v_due, v_cents, l.tz)
      on conflict (lease_id, due_on) do nothing;
      v_n := v_n + 1;
    end if;
    i := i + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function horsegpt.acre_rent_schedule(uuid) from public, anon, authenticated;
grant execute on function horsegpt.acre_rent_schedule(uuid) to authenticated, service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('acrebook_rows_per_day', '300', false, false, 'Counts land, leases, dates, values and photos together.', 'integer', 1, 10000, null, false, 'Land records a member can add in a day', 'AcreBook', 'rows'),
  ('acrebook_rents_ahead', '12', false, false, 'How many coming rent dates a lease writes into the list and Today.', 'integer', 1, 60, null, false, 'Rent dates written ahead for a lease', 'AcreBook', 'payments'),
  ('acrebook_renew_days', '60', false, false, 'Fills the renewal date on a new lease. The member can change it.', 'integer', 1, 730, null, false, 'Days before a lease ends to bring up renewal', 'AcreBook', 'days'),
  ('acrebook_soon_days', '45', false, false, 'How far ahead the AcreBook home page looks for rent, tax and renewal dates.', 'integer', 1, 365, null, false, 'Days ahead shown as coming up', 'AcreBook', 'days'),
  ('acrebook_sales_needed', '3', false, false, 'With fewer sales the page shows them but gives no estimate.', 'integer', 1, 20, null, false, 'Sales nearby needed for a land estimate', 'AcreBook', 'sales'),
  ('acrebook_sales_years', '3', false, false, 'Sales older than this are listed and left out of the estimate.', 'integer', 1, 30, null, false, 'Oldest sale used in a land estimate', 'AcreBook', 'years')
  on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
  select key, 'acrebook', category, value_kind, jsonb_strip_nulls(jsonb_build_object('min', min_value, 'max', max_value, 'max_length', max_length)), unit, label, description, 'low'
  from horsegpt.system_settings where key in ('acrebook_rows_per_day', 'acrebook_rents_ahead', 'acrebook_renew_days', 'acrebook_soon_days', 'acrebook_sales_needed', 'acrebook_sales_years');

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('acrebook_leases', 'id', '{id}', 'contract_legal_waiver', 'land_lease', null, 'other_name', 'owner_id', 'belongs_to', true, true, 'A lease on a piece of land, with its rent'),
  ('acrebook_rents', 'id', '{id}', 'financial_ledger_entry', 'land_rent', null, 'label', 'owner_id', 'belongs_to', true, true, 'One rent payment that is due or paid on a land lease'),
  ('acrebook_dates', 'id', '{id}', 'task_schedule_trip', 'land_date', null, 'title', 'owner_id', 'belongs_to', true, true, 'A tax, exemption, assessment or insurance date on a piece of land'),
  ('acrebook_values', 'id', '{id}', 'financial_ledger_entry', 'land_value', null, 'label', 'owner_id', 'belongs_to', true, true, 'What land is worth: a sale nearby, a tax value, an appraisal or the owner own number'),
  ('acrebook_photos', 'id', '{id}', 'document_artifact', 'land_photo', null, 'caption', 'owner_id', 'belongs_to', true, true, 'A drone, satellite or ground photo or a paper about a piece of land')
  on conflict (home_table) do nothing;
