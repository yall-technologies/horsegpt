-- DNA tests kept on the horse, and a member's answers to "is this registry record your horse?". Additive.
-- Undo: web/supabase/undo/UNDO_20261225117000_horsegpt_horse_dna_and_records.sql
-- A DNA result shows to other people only when the horse's own people say so. Nothing here orders or pays for a test.
create table if not exists horsegpt.horse_dna_tests (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  test text not null check (char_length(btrim(test)) between 1 and 80),
  lab text check (char_length(lab) <= 80),
  sent_on date,
  back_on date,
  result text check (char_length(result) <= 200),
  is_shown boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sent_on is null or back_on is null or back_on >= sent_on)
);
create index if not exists idx_horse_dna_tests_animal on horsegpt.horse_dna_tests (animal_id, created_at desc);
create index if not exists idx_horse_dna_tests_by on horsegpt.horse_dna_tests (created_by);

create table if not exists horsegpt.horse_record_answers (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  record_id text not null check (record_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  is_same boolean not null,
  percent smallint check (percent between 0 and 100),
  answered_by uuid default auth.uid() references auth.users (id) on delete set null,
  answered_at timestamptz not null default now(),
  unique (animal_id, record_id)
);
create index if not exists idx_horse_record_answers_by on horsegpt.horse_record_answers (answered_by);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_dna_kinds', '"Parentage, HYPP, HERDA, GBED, PSSM1, MH, IMM, Lethal white (OLWS), Color, Other"'::jsonb, false, true, 'The DNA tests offered in the list, with commas between them. Members can type any other.', 'text', null, null, 600, false, 'DNA tests offered', 'Horses', null),
  ('horse_dna_labs', '"UC Davis VGL, Etalon"'::jsonb, false, true, 'The DNA labs offered in the list, with commas between them. Members can type any other.', 'text', null, null, 600, false, 'DNA labs offered', 'Horses', null),
  ('horse_dna_max', '100'::jsonb, false, true, 'How many DNA tests one horse can have.', 'integer', 1, 1000, null, false, 'DNA tests on one horse', 'Horses', 'tests'),
  ('horse_dna_shown_first', 'false'::jsonb, false, true, 'On: a new DNA result starts out showing to everyone who can see the horse. Off: it starts out hidden until the member shows it.', 'boolean', null, null, null, false, 'New DNA results show to others', 'Horses', null),
  ('horse_record_least', '60'::jsonb, false, true, 'How sure a registry record has to be, in percent, before a member is asked if it is their horse.', 'integer', 50, 100, null, false, 'Sureness before asking about a record', 'Horses', 'percent'),
  ('horse_deadline_days', '180'::jsonb, false, true, 'How many days ahead program deadlines show on a horse.', 'integer', 1, 730, null, false, 'Program deadlines shown ahead', 'Horses', 'days')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else '{}'::jsonb end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('horse_dna_kinds', 'horse_dna_labs', 'horse_dna_max', 'horse_dna_shown_first', 'horse_record_least', 'horse_deadline_days')
on conflict (key) do nothing;

create or replace function horsegpt.horse_dna_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_most int := horsegpt.setting_int('horse_dna_max', 100);
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    if current_setting('horsegpt.merging', true) is distinct from 'on' then new.animal_id := old.animal_id; end if;
    new.created_by := old.created_by; return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('horse_dna:' || new.animal_id::text, 0));
  if (select count(*) from horsegpt.horse_dna_tests d where d.animal_id = new.animal_id) >= v_most then raise exception 'HG_LIMIT: %', v_most using errcode = '54000'; end if;
  return new;
end $$;
create trigger horse_dna_tests_guard before insert or update on horsegpt.horse_dna_tests for each row execute function horsegpt.horse_dna_guard();
revoke all on function horsegpt.horse_dna_guard() from public, anon, authenticated;

-- "Yes, that's my horse" ties the horse to the registry record; "No" keeps it from being asked again. Only an owner answers.
create or replace function horsegpt.horse_record_answer(p_animal uuid, p_record text, p_same boolean, p_percent int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.can_manage_animal(p_animal) then raise exception 'Only an owner can answer this' using errcode = '42501'; end if;
  insert into horsegpt.horse_record_answers as r (animal_id, record_id, is_same, percent, answered_by) values (p_animal, p_record, p_same, p_percent, (select auth.uid()))
  on conflict (animal_id, record_id) do update set is_same = excluded.is_same, percent = excluded.percent, answered_by = excluded.answered_by, answered_at = now();
  if p_same then update horsegpt.animals a set registry_ref = p_record where a.id = p_animal;
  else update horsegpt.animals a set registry_ref = null where a.id = p_animal and a.registry_ref = p_record;
  end if;
end $$;
revoke all on function horsegpt.horse_record_answer(uuid, text, boolean, int) from public, anon, authenticated;
grant execute on function horsegpt.horse_record_answer(uuid, text, boolean, int) to authenticated;

alter table horsegpt.horse_dna_tests enable row level security;
alter table horsegpt.horse_dna_tests force row level security;
alter table horsegpt.horse_record_answers enable row level security;
alter table horsegpt.horse_record_answers force row level security;
create policy horse_dna_tests_select on horsegpt.horse_dna_tests for select to authenticated using (horsegpt.can_edit_animal(animal_id) or (is_shown and horsegpt.can_view_animal(animal_id)));
create policy horse_dna_tests_insert on horsegpt.horse_dna_tests for insert to authenticated with check (horsegpt.can_edit_animal(animal_id) and created_by = (select auth.uid()));
create policy horse_dna_tests_update on horsegpt.horse_dna_tests for update to authenticated using (horsegpt.can_edit_animal(animal_id)) with check (horsegpt.can_edit_animal(animal_id));
create policy horse_dna_tests_delete on horsegpt.horse_dna_tests for delete to authenticated using (horsegpt.can_edit_animal(animal_id));
create policy horse_record_answers_select on horsegpt.horse_record_answers for select to authenticated using (horsegpt.can_edit_animal(animal_id));
revoke all on horsegpt.horse_dna_tests, horsegpt.horse_record_answers from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.horse_dna_tests to authenticated, service_role;
grant select on horsegpt.horse_record_answers to authenticated;
grant select, insert, update, delete on horsegpt.horse_record_answers to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_dna_tests', 'id', '{id}', 'document_artifact', 'horse_dna_test', null, 'test', 'created_by', 'created_by', true, false, 'A DNA test on a horse')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_dna_tests__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A DNA test is about a horse', 'horse_dna_tests', 'id', '{animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_dna_tests_node after insert or delete or update of animal_id, created_by, test on horsegpt.horse_dna_tests for each row execute function core.sync_node_trigger();

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_record_answers', 'id', '{id}', 'document_artifact', 'horse_record_answer', null, null, 'answered_by', 'created_by', true, false, 'An owner''s yes or no to a suggested registry record')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_record_answers__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'An answer about a registry record is about a horse', 'horse_record_answers', 'id', '{animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_record_answers_node after insert or delete or update of animal_id, answered_by on horsegpt.horse_record_answers for each row execute function core.sync_node_trigger();
