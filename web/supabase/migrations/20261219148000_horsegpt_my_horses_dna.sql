-- My Horses (StableBook) change file: HorseGPT DNA registry orders (spec S18, D5: UC Davis VGL first, Etalon second)
-- and the horse picker's size setting (S02). Build package W12.
--   dna_orders: one parentage check per horse; the kit price is copied from Admin Studio (dna_kit_price_cents) when
--   ordered. dna_order_events is the dated timeline. Staff move an order through its steps (dna_order_step, logged);
--   a parent the lab excludes is named, and the owner can re-test or change the parent on file. Papers say
--   "HorseGPT record, not a breed registration". Orders are private to whoever can edit the horse.
-- Undo: undo/UNDO_20261219148000_horsegpt_my_horses_dna.sql. Touches horsegpt only.

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('dna_kit_price_cents', '4500'::jsonb, false, true, 'Price of one HorseGPT DNA parentage kit, in cents.', 'integer', 0, 100000, false, 'DNA kit price', 'My Horses', 'cents'),
  ('horse_picker_most', '2000'::jsonb, false, true, 'Most horses one horse picker loads.', 'integer', 100, 10000, false, 'Horse picker size', 'My Horses', 'horses')
on conflict (key) do nothing;

create table if not exists horsegpt.dna_orders (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  lab text not null default 'uc_davis_vgl' check (lab in ('uc_davis_vgl', 'etalon')),
  status text not null default 'ordered' check (status in ('ordered', 'kit_sent', 'sample_received', 'result', 'papers_issued', 'not_matched', 'cancelled')),
  price_cents integer not null check (price_cents >= 0),
  sire_ok boolean,
  dam_ok boolean,
  papers_path text check (papers_path is null or char_length(papers_path) <= 300),
  ordered_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dna_orders_animal_idx on horsegpt.dna_orders (animal_id, created_at desc);
create index if not exists dna_orders_ordered_by_idx on horsegpt.dna_orders (ordered_by);
create table if not exists horsegpt.dna_order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references horsegpt.dna_orders (id) on delete cascade,
  status text not null,
  note text check (note is null or char_length(note) <= 500),
  at timestamptz not null default now()
);
create index if not exists dna_order_events_order_idx on horsegpt.dna_order_events (order_id, at);
alter table horsegpt.dna_orders enable row level security;
alter table horsegpt.dna_order_events enable row level security;
create policy dna_orders_read on horsegpt.dna_orders for select to authenticated using (horsegpt.can_edit_animal(animal_id) or horsegpt.is_admin());
create policy dna_order_events_read on horsegpt.dna_order_events for select to authenticated
  using (exists (select 1 from horsegpt.dna_orders o where o.id = order_id and (horsegpt.can_edit_animal(o.animal_id) or horsegpt.is_admin())));
grant select on horsegpt.dna_orders, horsegpt.dna_order_events to authenticated;

create function horsegpt.dna_order_start(p_animal uuid, p_lab text default 'uc_davis_vgl') returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.can_edit_animal(p_animal) then raise exception 'HG_NOT_EDITOR' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.dna_orders o where o.animal_id = p_animal and o.status in ('ordered', 'kit_sent', 'sample_received', 'result')) then
    raise exception 'HG_DNA_OPEN' using errcode = '22023';
  end if;
  insert into horsegpt.dna_orders (animal_id, lab, price_cents, ordered_by)
  values (p_animal, coalesce(p_lab, 'uc_davis_vgl'), horsegpt.setting_int('dna_kit_price_cents'), (select auth.uid())) returning id into v_id;
  insert into horsegpt.dna_order_events (order_id, status) values (v_id, 'ordered');
  return v_id;
end $$;
alter function horsegpt.dna_order_start(uuid, text) owner to postgres;
revoke all on function horsegpt.dna_order_start(uuid, text) from public, anon;
grant execute on function horsegpt.dna_order_start(uuid, text) to authenticated;

-- Staff: move an order to its next step, with the lab's answer for sire and dam and the papers file when issued.
create function horsegpt.dna_order_step(p_order uuid, p_status text, p_note text, p_sire_ok boolean, p_dam_ok boolean, p_papers_path text)
  returns void language plpgsql security definer set search_path = '' as $$
declare v_old jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select to_jsonb(o) into v_old from horsegpt.dna_orders o where o.id = p_order;
  if v_old is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.dna_orders set status = p_status, sire_ok = coalesce(p_sire_ok, sire_ok), dam_ok = coalesce(p_dam_ok, dam_ok),
         papers_path = coalesce(nullif(btrim(coalesce(p_papers_path, '')), ''), papers_path), updated_at = now()
   where id = p_order;
  insert into horsegpt.dna_order_events (order_id, status, note) values (p_order, p_status, nullif(btrim(coalesce(p_note, '')), ''));
  perform horsegpt.audit_write('my_horses.dna_step', 'dna_order', p_order::text, v_old,
    (select to_jsonb(o) from horsegpt.dna_orders o where o.id = p_order), null);
end $$;
alter function horsegpt.dna_order_step(uuid, text, text, boolean, boolean, text) owner to postgres;
revoke all on function horsegpt.dna_order_step(uuid, text, text, boolean, boolean, text) from public, anon;
grant execute on function horsegpt.dna_order_step(uuid, text, text, boolean, boolean, text) to authenticated;
