-- HorseGPT papers: one printed sheet an owner makes for a horse, with a code anyone can check. And DNA parentage tests asked for in the app,
-- on StableBook's existing price and order tables. Additive.
-- Undo: web/supabase/undo/UNDO_20261226130000_horsegpt_horse_papers.sql
-- Papers keep the facts as they were the day they were made. Parentage reads "checked by DNA" only after an admin wrote down a lab result
-- that matched both parents. Asking for a test starts OFF, and nothing here takes money.
create table if not exists horsegpt.horse_papers (
  id uuid primary key default gen_random_uuid(),
  -- Checked at the end: when a member's account is deleted, both their names and the horse go in one step, in no set order.
  animal_id uuid not null references horsegpt.animals (id) on delete cascade deferrable initially deferred,
  code text not null unique default upper(encode(extensions.gen_random_bytes(8), 'hex')) check (code ~ '^[0-9A-F]{16}$'),
  facts jsonb not null,
  dna_checked boolean not null default false,
  breed_papers text not null default 'none' check (breed_papers in ('none', 'held', 'never_signed', 'lost')),
  for_owner uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  stopped_at timestamptz
);
create index if not exists idx_horse_papers_animal on horsegpt.horse_papers (animal_id, created_at desc);
create index if not exists idx_horse_papers_owner on horsegpt.horse_papers (for_owner);
create index if not exists idx_horse_papers_by on horsegpt.horse_papers (created_by, created_at desc);

alter table horsegpt.stablebook_dna_orders add column if not exists sire text;
alter table horsegpt.stablebook_dna_orders add column if not exists dam text;
alter table horsegpt.stablebook_dna_orders add column if not exists lab_number text;
alter table horsegpt.stablebook_dna_orders add column if not exists note text;
alter table horsegpt.stablebook_dna_orders add column if not exists sent_on date;
alter table horsegpt.stablebook_dna_orders add column if not exists result text;
alter table horsegpt.stablebook_dna_orders add column if not exists result_on date;
alter table horsegpt.stablebook_dna_orders add column if not exists stopped_at timestamptz;
alter table horsegpt.stablebook_dna_orders add column if not exists for_owner uuid references auth.users (id) on delete set null;
-- A test goes with its horse. The table had no such tie before, so rows from before are not looked at.
alter table horsegpt.stablebook_dna_orders add constraint stablebook_dna_orders_animal_id_fkey foreign key (animal_id) references horsegpt.animals (id) on delete cascade deferrable initially deferred not valid;
create index if not exists idx_stablebook_dna_orders_for on horsegpt.stablebook_dna_orders (for_owner);
create index if not exists idx_stablebook_dna_orders_animal on horsegpt.stablebook_dna_orders (animal_id, created_at desc);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_papers_on', 'true'::jsonb, false, true, 'On: owners can make HorseGPT papers for a horse, with a code anyone can check. Off: no papers are made and no code opens.', 'boolean', null, null, null, false, 'HorseGPT papers', 'Horses', null),
  ('horse_papers_per_day', '20'::jsonb, false, true, 'How many times a day one member can make papers.', 'integer', 1, 500, null, false, 'Papers made in a day', 'Horses', 'papers'),
  ('horse_papers_words', '"HorseGPT papers are a record the owner keeps on HorseGPT. They are not a breed registration and do not prove who owns the horse."'::jsonb, false, true, 'The line printed at the bottom of every HorseGPT paper and shown when its code is checked.', 'text', null, null, 400, false, 'Line printed on HorseGPT papers', 'Horses', null),
  ('horse_dna_orders_on', 'false'::jsonb, false, true, 'On: owners can ask for a DNA parentage test from the labs in the price list. Turn it on only once a lab has agreed to the price. Nobody is charged in the app.', 'boolean', null, null, null, false, 'DNA tests ordered in the app', 'Horses', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'stablebook', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else '{}'::jsonb end,
       s.unit, s.label, s.description, case s.key when 'horse_papers_on' then 'medium' when 'horse_papers_per_day' then 'low' when 'horse_papers_words' then 'medium' when 'horse_dna_orders_on' then 'high' end
  from horsegpt.system_settings s
 where s.key in ('horse_papers_on', 'horse_papers_per_day', 'horse_papers_words', 'horse_dna_orders_on')
on conflict (key) do nothing;

-- The facts a paper prints, read from the horse as it is now.
create or replace function horsegpt.horse_papers_facts(p_animal uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', a.name, 'barn_name', a.barn_name, 'species', a.species, 'breed', a.breed, 'sex', a.sex, 'color', a.color,
           'foaled', coalesce(a.foaled_on::text, a.foal_year::text), 'markings', a.markings, 'sire', a.sire, 'dam', a.dam)
    from horsegpt.animals a where a.id = p_animal;
$$;

-- The newest finished test for the sire and dam on the horse's page now says both match. A newer "does not match" beats an older match.
create or replace function horsegpt.horse_dna_matched(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select o.result = 'match' from horsegpt.stablebook_dna_orders o join horsegpt.animals a on a.id = o.animal_id
                    where o.animal_id = p_animal and o.result is not null and o.stopped_at is null
                      and lower(btrim(o.sire)) = lower(btrim(a.sire)) and lower(btrim(o.dam)) = lower(btrim(a.dam))
                    order by o.result_on desc, o.created_at desc, o.id limit 1), false);
$$;

create or replace function horsegpt.horse_papers_make(p_animal uuid, p_breed_papers text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_facts jsonb; v_owner uuid; v_code text; v_need text; v_most int := horsegpt.setting_int('horse_papers_per_day', 20);
begin
  if v_me is null or not horsegpt.can_manage_animal(p_animal) then raise exception 'Only an owner or someone with full rights can make papers' using errcode = '42501'; end if;
  if not horsegpt.horse_switch('horse_papers_on') then raise exception 'HG_OFF: papers are switched off' using errcode = '22023'; end if;
  v_facts := horsegpt.horse_papers_facts(p_animal);
  select string_agg(k, ',' order by n) into v_need from unnest(array['sex', 'color', 'foaled']) with ordinality x(k, n)
   where nullif(btrim(coalesce(v_facts ->> k, '')), '') is null or v_facts ->> k = 'unknown';
  if v_need is not null then raise exception 'HG_NEED: %', v_need using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('horse_papers:' || v_me::text, 0));
  if (select count(*) from horsegpt.horse_papers p where p.created_by = v_me and p.created_at > now() - interval '1 day') >= v_most then
    raise exception 'HG_LIMIT: %', v_most using errcode = '54000';
  end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = p_animal;
  insert into horsegpt.horse_papers (animal_id, facts, dna_checked, breed_papers, for_owner, created_by)
  values (p_animal, v_facts, horsegpt.horse_dna_matched(p_animal), p_breed_papers, v_owner, v_me) returning code into v_code;
  return v_code;
end $$;

create or replace function horsegpt.horse_papers_stop(p_paper uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.horse_papers p set stopped_at = now() from horsegpt.animals a
   where p.id = p_paper and p.stopped_at is null and a.id = p.animal_id and a.owner_id is not distinct from p.for_owner and horsegpt.can_manage_animal(p.animal_id);
  if not found then raise exception 'HG_NOT_FOUND: those papers are already stopped' using errcode = '22023'; end if;
end $$;

-- What a code shows to anyone. Papers stop being current when newer ones are made, the owner stops them, the horse is sold or a printed fact changes.
-- Nobody's name is in the answer.
create or replace function horsegpt.horse_papers_open(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('facts', p.facts, 'dna_checked', p.dna_checked, 'breed_papers', p.breed_papers, 'made_on', p.created_at,
           'state', case when p.stopped_at is not null then 'stopped'
                         when p.for_owner is distinct from a.owner_id then 'sold'
                         when exists (select 1 from horsegpt.horse_papers n where n.animal_id = p.animal_id and n.created_at > p.created_at) then 'replaced'
                         when p.facts is distinct from horsegpt.horse_papers_facts(p.animal_id) then 'changed'
                         when p.dna_checked and not horsegpt.horse_dna_matched(p.animal_id) then 'changed' else 'current' end)
    from horsegpt.horse_papers p join horsegpt.animals a on a.id = p.animal_id
   where p.code = p_code and a.hidden_at is null and horsegpt.horse_switch('horse_papers_on');
$$;

create or replace function horsegpt.horse_dna_ask(p_animal uuid, p_lab text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); a horsegpt.animals%rowtype; v_price int; v_id uuid;
begin
  if v_me is null or not horsegpt.can_manage_animal(p_animal) then raise exception 'Only an owner or someone with full rights can ask for a test' using errcode = '42501'; end if;
  if not horsegpt.horse_switch('horse_dna_orders_on') then raise exception 'HG_OFF: tests are switched off' using errcode = '22023'; end if;
  select * into a from horsegpt.animals x where x.id = p_animal for update;
  if nullif(btrim(coalesce(a.sire, '')), '') is null or nullif(btrim(coalesce(a.dam, '')), '') is null then raise exception 'HG_NEED: sire and dam' using errcode = '22023'; end if;
  select p.price_cents into v_price from horsegpt.stablebook_dna_prices p where p.lab_key = p_lab and p.status = 'active';
  if v_price is null then raise exception 'HG_NOT_FOUND: that lab is not on the list' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.stablebook_dna_orders o where o.animal_id = p_animal and o.result is null and o.stopped_at is null) then
    raise exception 'HG_ALREADY: a test is already open' using errcode = '23505';
  end if;
  insert into horsegpt.stablebook_dna_orders (owner_id, animal_id, lab_key, price_cents, sire, dam, for_owner) values (v_me, p_animal, p_lab, v_price, a.sire, a.dam, a.owner_id) returning id into v_id;
  return v_id;
end $$;

-- Two steps for whoever asked, or anyone else who manages the horse for the same owner: the sample went in the mail, or never mind (only before staff arranged it).
create or replace function horsegpt.horse_dna_step(p_order uuid, p_step text, p_day date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.stablebook_dna_orders%rowtype;
begin
  select * into o from horsegpt.stablebook_dna_orders x where x.id = p_order
     and (x.owner_id = (select auth.uid()) or (horsegpt.can_manage_animal(x.animal_id) and exists (select 1 from horsegpt.animals a where a.id = x.animal_id and a.owner_id = x.for_owner))) for update;
  if o.id is null then raise exception 'HG_NOT_FOUND: that test is not yours' using errcode = '42501'; end if;
  if p_step = 'sent' and o.status = 'ordered' and o.result is null and o.stopped_at is null and p_day between o.created_at::date - 1 and current_date + 1 then
    update horsegpt.stablebook_dna_orders set sent_on = p_day where id = o.id;
  elsif p_step = 'stop' and o.status = 'quoted' and o.stopped_at is null then
    update horsegpt.stablebook_dna_orders set stopped_at = now() where id = o.id;
  else raise exception 'HG_STEP: that step is not open now' using errcode = '22023';
  end if;
end $$;

-- Staff: arrange the test with the lab, write down what the lab found, or stop it. Each step is in the audit log and tells the member.
-- When whoever asked has no rights to the horse any more, its owner gets the test. Nothing is told to somebody the horse was sold by.
create or replace function horsegpt.admin_dna_order(p_order uuid, p_step text, p_lab_number text, p_note text, p_result text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.stablebook_dna_orders%rowtype; n horsegpt.stablebook_dna_orders%rowtype; v_name text; v_owner uuid; v_to uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then raise exception 'HG_REASON: write a reason of at least 5 letters' using errcode = '22023'; end if;
  select * into o from horsegpt.stablebook_dna_orders x where x.id = p_order for update;
  if o.id is null then raise exception 'HG_NOT_FOUND: no such test' using errcode = '22023'; end if;
  if o.stopped_at is not null or (p_step = 'arranged' and o.result is not null) or (p_step = 'result' and o.status = 'quoted') or p_step not in ('arranged', 'result', 'stop')
     or (p_step = 'result' and coalesce(p_result, '') not in ('match', 'sire_no', 'dam_no', 'both_no', 'unclear')) then
    raise exception 'HG_STEP: that step is not open now' using errcode = '22023';
  end if;
  select left(coalesce(a.barn_name, a.name), 120), a.owner_id into v_name, v_owner from horsegpt.animals a where a.id = o.animal_id;
  v_to := case when o.owner_id = v_owner or exists (select 1 from horsegpt.animal_ties t where t.animal_id = o.animal_id and t.party_user_id = o.owner_id and t.status = 'active' and t.permission = 'manage') then o.owner_id
               when o.for_owner = v_owner then v_owner end;
  update horsegpt.stablebook_dna_orders x set
         owner_id = coalesce(v_to, x.owner_id), status = case when p_step = 'arranged' then 'ordered' when p_step = 'result' and p_result = 'match' then 'papers_ready' when p_step = 'result' then 'ordered' else x.status end,
         lab_number = coalesce(nullif(left(btrim(p_lab_number), 80), ''), x.lab_number), note = coalesce(nullif(left(btrim(p_note), 1000), ''), x.note),
         result = case when p_step = 'result' then p_result else x.result end, result_on = case when p_step = 'result' then current_date else x.result_on end,
         stopped_at = case when p_step = 'stop' then now() end
   where x.id = o.id returning * into n;
  perform horsegpt.audit_write('dna_order.' || p_step, 'stablebook_dna_order', o.id::text, jsonb_build_object('status', o.status, 'result', o.result), jsonb_build_object('status', n.status, 'result', n.result, 'lab_number', n.lab_number), p_reason);
  if v_to is null then return; end if;
  perform horsegpt.notify(v_to, 'horses', 'dna_order', case p_step when 'arranged' then 'The DNA test for ' || v_name || ' is ready for its sample' when 'result' then 'The DNA result for ' || v_name || ' is in' else 'The DNA test for ' || v_name || ' was stopped' end,
                          null, '/horses/a-' || o.animal_id::text || '/papers');
end $$;

-- A horse with a new owner: a test that was still open stops, so the new owner can ask for their own and no result goes to the last one.
create or replace function horsegpt.dna_orders_over()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_asked uuid;
begin
  for v_asked in update horsegpt.stablebook_dna_orders o set stopped_at = now() where o.animal_id = new.id and o.result is null and o.stopped_at is null returning o.owner_id loop
    perform horsegpt.notify(v_asked, 'horses', 'dna_order', 'The DNA test for ' || left(coalesce(new.barn_name, new.name), 120) || ' was stopped: the horse has a new owner', null, '/horses');
  end loop;
  return null;
end $$;
create trigger animals_dna_orders_over after update of owner_id on horsegpt.animals for each row when (old.owner_id is distinct from new.owner_id) execute function horsegpt.dna_orders_over();
-- A horse's hand-overs go just before the horse does. Deleting a member blanks their name on those rows in the same step, and that stopped the whole delete.
create or replace function horsegpt.animals_hand_overs_go() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.animal_transfers t where t.animal_id = old.id;
  return old;
end $$;
revoke all on function horsegpt.animals_hand_overs_go() from public, anon, authenticated;
create or replace trigger animals_hand_overs_go before delete on horsegpt.animals for each row execute function horsegpt.animals_hand_overs_go();

create or replace function horsegpt.admin_dna_price(p_lab text, p_label text, p_cents int, p_on boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_was jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then raise exception 'HG_REASON: write a reason of at least 5 letters' using errcode = '22023'; end if;
  if p_lab !~ '^[a-z0-9_]{2,40}$' or char_length(btrim(coalesce(p_label, ''))) not between 1 and 80 or p_cents is null or p_cents < 0 then raise exception 'HG_BAD: check the name and price' using errcode = '22023'; end if;
  select to_jsonb(p) - 'id' into v_was from horsegpt.stablebook_dna_prices p where p.lab_key = p_lab;
  insert into horsegpt.stablebook_dna_prices as p (lab_key, lab_label, price_cents, status) values (p_lab, btrim(p_label), p_cents, case when p_on then 'active' else 'retired' end)
  on conflict (lab_key) do update set lab_label = excluded.lab_label, price_cents = excluded.price_cents, status = excluded.status;
  perform horsegpt.audit_write('dna_price.set', 'stablebook_dna_price', p_lab, v_was, jsonb_build_object('lab_label', btrim(p_label), 'price_cents', p_cents, 'on', p_on), p_reason);
end $$;

-- An owner reads the papers made while they had the horse. Papers and tests are written only by the functions above.
alter table horsegpt.horse_papers enable row level security;
alter table horsegpt.horse_papers force row level security;
create policy horse_papers_select on horsegpt.horse_papers for select to authenticated
  using (horsegpt.can_manage_animal(animal_id) and exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id is not distinct from for_owner));
revoke all on horsegpt.horse_papers from public, anon, authenticated;
grant select on horsegpt.horse_papers to authenticated;
grant select, insert, update, delete on horsegpt.horse_papers to service_role;
revoke insert, update, delete on horsegpt.stablebook_dna_orders from authenticated;
-- Everyone who manages the horse sees the tests asked for under its owner now, so nobody is told "already open" about a test they can't see.
create policy stablebook_dna_orders_managers on horsegpt.stablebook_dna_orders for select to authenticated
  using (horsegpt.can_manage_animal(animal_id) and exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = for_owner));

revoke all on function horsegpt.horse_papers_facts(uuid), horsegpt.horse_dna_matched(uuid), horsegpt.dna_orders_over(), horsegpt.horse_papers_make(uuid, text), horsegpt.horse_papers_stop(uuid), horsegpt.horse_papers_open(text), horsegpt.horse_dna_ask(uuid, text),
  horsegpt.horse_dna_step(uuid, text, date), horsegpt.admin_dna_order(uuid, text, text, text, text, text), horsegpt.admin_dna_price(text, text, int, boolean, text) from public, anon, authenticated;
grant execute on function horsegpt.horse_papers_make(uuid, text), horsegpt.horse_papers_stop(uuid), horsegpt.horse_dna_ask(uuid, text), horsegpt.horse_dna_step(uuid, text, date),
  horsegpt.admin_dna_order(uuid, text, text, text, text, text), horsegpt.admin_dna_price(text, text, int, boolean, text) to authenticated;
grant execute on function horsegpt.horse_papers_open(text) to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_papers', 'id', '{id}', 'document_artifact', 'horse_paper', null, null, 'created_by', 'created_by', true, false, 'HorseGPT papers made for a horse')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_papers__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'HorseGPT papers are about a horse', 'horse_papers', 'id', '{animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_papers_node after insert or delete or update of animal_id, created_by on horsegpt.horse_papers for each row execute function core.sync_node_trigger();

-- Two copies put together: their papers and tests go with the horse. The rest of both functions is unchanged.
create or replace function horsegpt.horse_merge_lines(p_animal uuid)
returns table (place int, home text, line uuid) language sql stable security definer set search_path = '' as $$
  select 0, 'animal_photos', x.id from horsegpt.animal_photos x where x.animal_id = p_animal
  union all select 1, 'animal_parentage', x.row_uuid from horsegpt.animal_parentage x where x.animal_id = p_animal
  union all select 2, 'animal_parentage.parent_animal_id', x.row_uuid from horsegpt.animal_parentage x where x.parent_animal_id = p_animal
  union all select 3, 'calendar_event_animals', x.row_uuid from horsegpt.calendar_event_animals x where x.animal_id = p_animal
  union all select 4, 'calendar_events', x.id from horsegpt.calendar_events x where x.animal_id = p_animal
  union all select 5, 'care_records', x.id from horsegpt.care_records x where x.animal_id = p_animal
  union all select 6, 'equipment', x.id from horsegpt.equipment x where x.animal_id = p_animal
  union all select 7, 'expense_splits', x.row_uuid from horsegpt.expense_splits x where x.animal_id = p_animal
  union all select 8, 'expenses', x.id from horsegpt.expenses x where x.animal_id = p_animal
  union all select 9, 'feed_plans', x.id from horsegpt.feed_plans x where x.animal_id = p_animal
  union all select 10, 'goals', x.id from horsegpt.goals x where x.animal_id = p_animal
  union all select 11, 'horse_dna_tests', x.id from horsegpt.horse_dna_tests x where x.animal_id = p_animal
  union all select 12, 'horse_heights', x.id from horsegpt.horse_heights x where x.animal_id = p_animal
  union all select 13, 'horse_id_photos', x.id from horsegpt.horse_id_photos x where x.animal_id = p_animal
  union all select 14, 'horse_life', x.id from horsegpt.horse_life x where x.animal_id = p_animal
  union all select 15, 'horse_list_items', x.id from horsegpt.horse_list_items x where x.animal_id = p_animal
  union all select 16, 'horse_milestones', x.id from horsegpt.horse_milestones x where x.animal_id = p_animal
  union all select 17, 'horse_quiet_events', x.id from horsegpt.horse_quiet_events x where x.animal_id = p_animal
  union all select 18, 'horse_result_videos', x.id from horsegpt.horse_result_videos x where x.animal_id = p_animal
  union all select 19, 'known_facts', x.id from horsegpt.known_facts x where x.animal_id = p_animal
  union all select 20, 'medication_plans', x.id from horsegpt.medication_plans x where x.animal_id = p_animal
  union all select 21, 'pedigree_notes', x.id from horsegpt.pedigree_notes x where x.animal_id = p_animal
  union all select 22, 'place_assignments', x.id from horsegpt.place_assignments x where x.animal_id = p_animal
  union all select 23, 'program_enrollments', x.id from horsegpt.program_enrollments x where x.animal_id = p_animal
  union all select 24, 'results', x.id from horsegpt.results x where x.animal_id = p_animal
  union all select 25, 'rider_goals', x.id from horsegpt.rider_goals x where x.animal_id = p_animal
  union all select 26, 'show_day_plans', x.id from horsegpt.show_day_plans x where x.animal_id = p_animal
  union all select 27, 'standings', x.id from horsegpt.standings x where x.animal_id = p_animal
  union all select 28, 'training_logs', x.id from horsegpt.training_logs x where x.animal_id = p_animal
  union all select 29, 'training_plans', x.id from horsegpt.training_plans x where x.animal_id = p_animal
  union all select 30, 'uploads', x.id from horsegpt.uploads x where x.animal_id = p_animal
  union all select 31, 'watches', x.id from horsegpt.watches x where x.animal_id = p_animal
  union all select 32, 'animal_identifiers', x.id from horsegpt_lockbox.animal_identifiers x where x.animal_id = p_animal
  union all select 33, 'chat_documents', x.id from horsegpt_lockbox.chat_documents x where x.animal_id = p_animal
  union all select 34, 'horse_video_links', x.id from horsegpt.horse_video_links x where x.animal_id = p_animal
  union all select 35, 'result_marks', x.id from horsegpt.result_marks x where x.animal_id = p_animal
  union all select 36, 'horse_papers', x.id from horsegpt.horse_papers x where x.animal_id = p_animal
  union all select 37, 'stablebook_dna_orders', x.id from horsegpt.stablebook_dna_orders x where x.animal_id = p_animal
  order by 1;
$$;

create or replace function horsegpt.horse_merge_move(p_home text, p_row uuid, p_from uuid, p_to uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_now uuid;
begin
  case p_home
    when 'animal_photos' then update horsegpt.animal_photos x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_parentage' then update horsegpt.animal_parentage x set animal_id = p_to where x.row_uuid = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_parentage.parent_animal_id' then update horsegpt.animal_parentage x set parent_animal_id = p_to where x.row_uuid = p_row and x.parent_animal_id = p_from returning x.parent_animal_id into v_now;
    when 'calendar_event_animals' then update horsegpt.calendar_event_animals x set animal_id = p_to where x.row_uuid = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'calendar_events' then update horsegpt.calendar_events x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'care_records' then update horsegpt.care_records x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'equipment' then update horsegpt.equipment x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'expense_splits' then update horsegpt.expense_splits x set animal_id = p_to where x.row_uuid = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'expenses' then update horsegpt.expenses x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'feed_plans' then update horsegpt.feed_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'goals' then update horsegpt.goals x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_dna_tests' then update horsegpt.horse_dna_tests x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_heights' then update horsegpt.horse_heights x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_id_photos' then update horsegpt.horse_id_photos x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_life' then update horsegpt.horse_life x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_list_items' then update horsegpt.horse_list_items x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_milestones' then update horsegpt.horse_milestones x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_quiet_events' then update horsegpt.horse_quiet_events x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_result_videos' then update horsegpt.horse_result_videos x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_video_links' then update horsegpt.horse_video_links x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'known_facts' then update horsegpt.known_facts x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'medication_plans' then update horsegpt.medication_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'pedigree_notes' then update horsegpt.pedigree_notes x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'place_assignments' then update horsegpt.place_assignments x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'program_enrollments' then update horsegpt.program_enrollments x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'results' then update horsegpt.results x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'rider_goals' then update horsegpt.rider_goals x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'show_day_plans' then update horsegpt.show_day_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'standings' then update horsegpt.standings x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'training_logs' then update horsegpt.training_logs x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'training_plans' then update horsegpt.training_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'uploads' then update horsegpt.uploads x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'watches' then update horsegpt.watches x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_identifiers' then update horsegpt_lockbox.animal_identifiers x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'chat_documents' then update horsegpt_lockbox.chat_documents x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'result_marks' then update horsegpt.result_marks x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_papers' then update horsegpt.horse_papers x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'stablebook_dna_orders' then update horsegpt.stablebook_dna_orders x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    else return false;
  end case;
  return coalesce(v_now = p_to, false);
exception when unique_violation or check_violation or invalid_parameter_value then return false;
end $$;
revoke all on function horsegpt.horse_merge_lines(uuid), horsegpt.horse_merge_move(text, uuid, uuid, uuid) from public, anon, authenticated;
