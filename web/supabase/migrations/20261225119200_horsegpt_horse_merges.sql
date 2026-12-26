-- The same horse added twice: its owner folds one copy into the other. Nothing is deleted, and the owner can take it apart again. Additive.
-- Undo: web/supabase/undo/UNDO_20261225119200_horsegpt_horse_merges.sql
-- It moves what a member saved on the copy (photos, care, results, story and so on) and remembers each line it moved.
-- A copy with anything else tied to it, such as a sale, lease, contract, entry or another person, is refused until that is finished.
create table if not exists horsegpt.horse_merges (
  id uuid primary key default gen_random_uuid(),
  kept_id uuid not null references horsegpt.animals (id) on delete cascade,
  copy_id uuid not null references horsegpt.animals (id) on delete cascade,
  merged_by uuid default auth.uid() references auth.users (id) on delete set null,
  moved jsonb not null default '[]'::jsonb,
  filled jsonb not null default '{}'::jsonb,
  was jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  check (kept_id <> copy_id)
);
create unique index if not exists horse_merges_one_open on horsegpt.horse_merges (copy_id) where undone_at is null;
create index if not exists idx_horse_merges_copy on horsegpt.horse_merges (copy_id);
create index if not exists idx_horse_merges_kept on horsegpt.horse_merges (kept_id);
create index if not exists idx_horse_merges_by on horsegpt.horse_merges (merged_by);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_merge_on', 'true'::jsonb, false, true, 'On: an owner can put two copies of the same horse together. Off: the page says it is switched off. Copies already put together can still be taken apart.', 'boolean', null, null, null, false, 'Put two copies together', 'Horses', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind, '{}'::jsonb, s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'horse_merge_on'
on conflict (key) do nothing;

-- Every place a horse is named is in one of three lists. These lines go with the horse, photos first because ID photos point at them.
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
  order by 1;
$$;

-- These stop a merge: sales, leases, contracts, shared access, entries and breeding. Left quietly on the copy: ai_reviews, app_runs, barn_messages, horse_alerts, horse_cards, horse_field_settings, horse_limits, horse_merges, horse_record_answers, horse_revisions, horse_tag_notes, horse_tags, horse_uses, horse_views, result_upload_rows.
-- web/supabase/test/rls_horse_merges.mjs fails when a new table names a horse and is in none of the three.
create or replace function horsegpt.horse_merge_busy(p_animal uuid)
returns text language sql stable security definer set search_path = '' as $$
  select b.home from (
  select 'animal_disputes' where exists (select 1 from horsegpt.animal_disputes x where x.animal_id = p_animal)
  union all select 'animal_leases' where exists (select 1 from horsegpt.animal_leases x where x.animal_id = p_animal)
  union all select 'animal_liens' where exists (select 1 from horsegpt.animal_liens x where x.animal_id = p_animal)
  union all select 'animal_transfers' where exists (select 1 from horsegpt.animal_transfers x where x.animal_id = p_animal)
  union all select 'barn_cameras' where exists (select 1 from horsegpt.barn_cameras x where x.animal_id = p_animal)
  union all select 'barn_horses' where exists (select 1 from horsegpt.barn_horses x where x.animal_id = p_animal)
  union all select 'board_plans' where exists (select 1 from horsegpt.board_plans x where x.animal_id = p_animal)
  union all select 'bookings' where exists (select 1 from horsegpt.bookings x where x.animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.foal_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.mare_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.recipient_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.stallion_animal_id = p_animal)
  union all select 'care_helper_asks' where exists (select 1 from horsegpt.care_helper_asks x where x.animal_id = p_animal)
  union all select 'care_invites' where exists (select 1 from horsegpt.care_invites x where x.animal_id = p_animal)
  union all select 'client_contracts' where exists (select 1 from horsegpt.client_contracts x where x.animal_id = p_animal)
  union all select 'entries' where exists (select 1 from horsegpt.entries x where x.animal_id = p_animal)
  union all select 'groups' where exists (select 1 from horsegpt.groups x where x.animal_id = p_animal)
  union all select 'horse_links' where exists (select 1 from horsegpt.horse_links x where x.animal_id = p_animal)
  union all select 'horse_shares' where exists (select 1 from horsegpt.horse_shares x where x.animal_id = p_animal)
  union all select 'invoice_lines' where exists (select 1 from horsegpt.invoice_lines x where x.animal_id = p_animal)
  union all select 'listings' where exists (select 1 from horsegpt.listings x where x.animal_id = p_animal)
  union all select 'ownership_changes' where exists (select 1 from horsegpt.ownership_changes x where x.animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.mare_animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.stallion_animal_id = p_animal)
  union all select 'provider_horses' where exists (select 1 from horsegpt.provider_horses x where x.animal_id = p_animal)
  union all select 'race_entries' where exists (select 1 from horsegpt.race_entries x where x.animal_id = p_animal)
  union all select 'racing_partnerships' where exists (select 1 from horsegpt.racing_partnerships x where x.animal_id = p_animal)
  union all select 'sale_results' where exists (select 1 from horsegpt.sale_results x where x.animal_id = p_animal)
  union all select 'sales_leads' where exists (select 1 from horsegpt.sales_leads x where x.animal_id = p_animal)
  union all select 'stall_bookings' where exists (select 1 from horsegpt.stall_bookings x where x.animal_id = p_animal)
  union all select 'stallion_details' where exists (select 1 from horsegpt.stallion_details x where x.animal_id = p_animal)
  union all select 'stallion_semen_log' where exists (select 1 from horsegpt.stallion_semen_log x where x.animal_id = p_animal)
  union all select 'safety_checkins' where exists (select 1 from horsegpt_lockbox.safety_checkins x where x.animal_id = p_animal)) b(home) limit 1;
$$;

-- Moves one line from one horse to another. False when it stays: the other horse already has its own, or that table keeps a line with its first horse.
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
    else return false;
  end case;
  return coalesce(v_now = p_to, false);
exception when unique_violation or check_violation or invalid_parameter_value then return false;
end $$;
revoke all on function horsegpt.horse_merge_lines(uuid), horsegpt.horse_merge_busy(uuid), horsegpt.horse_merge_move(text, uuid, uuid, uuid) from public, anon, authenticated;

create or replace function horsegpt.horse_merge(p_kept uuid, p_copy uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); k horsegpt.animals%rowtype; c horsegpt.animals%rowtype; p record; v_busy text; v_moved jsonb := '[]'::jsonb; v_left int := 0; v_filled jsonb; v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'HG_NOT_ALLOWED: sign in first' using errcode = '42501'; end if;
  if not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'horse_merge_on'), true) then raise exception 'HG_OFF: switched off' using errcode = '22023'; end if;
  if p_kept = p_copy then raise exception 'HG_BAD_VALUE: pick two horses' using errcode = '22023'; end if;
  perform 1 from horsegpt.animals a where a.id in (p_kept, p_copy) order by a.id for update;
  select * into k from horsegpt.animals a where a.id = p_kept and a.owner_id = v_me;
  select * into c from horsegpt.animals a where a.id = p_copy and a.owner_id = v_me;
  if k.id is null or c.id is null then raise exception 'HG_NOT_ALLOWED: both have to be yours' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.horse_merges m where m.undone_at is null and (p_copy in (m.copy_id, m.kept_id) or m.copy_id = p_kept)) then raise exception 'HG_ALREADY: one of them is already part of a merge' using errcode = '22023'; end if;
  if k.species <> c.species or (k.foal_year is not null and c.foal_year is not null and k.foal_year <> c.foal_year)
     or (k.registry_ref is not null and c.registry_ref is not null and k.registry_ref <> c.registry_ref) then raise exception 'HG_DIFFERENT: these look like two different horses' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.animal_ties t where t.animal_id = p_copy and t.party_user_id is distinct from v_me) then raise exception 'HG_BUSY: animal_ties' using errcode = '22023'; end if;
  v_busy := horsegpt.horse_merge_busy(p_copy);
  if v_busy is not null then raise exception 'HG_BUSY: %', v_busy using errcode = '22023'; end if;

  perform set_config('horsegpt.merging', 'on', true);
  for p in select x.home, x.line from horsegpt.horse_merge_lines(p_copy) x order by x.place loop
    if horsegpt.horse_merge_move(p.home, p.line, p_copy, p_kept) then v_moved := v_moved || jsonb_build_array(jsonb_build_array(p.home, p.line)); else v_left := v_left + 1; end if;
  end loop;
  perform set_config('horsegpt.merging', '', true);

  v_filled := jsonb_strip_nulls(jsonb_build_object(
    'barn_name', case when k.barn_name is null then c.barn_name end, 'breed', case when k.breed is null then c.breed end, 'sex', case when k.sex is null then c.sex end,
    'color', case when k.color is null then c.color end, 'foal_year', case when k.foal_year is null then c.foal_year end, 'foaled_on', case when k.foaled_on is null then c.foaled_on end,
    'sire', case when k.sire is null then c.sire end, 'dam', case when k.dam is null then c.dam end, 'markings', case when k.markings is null then c.markings end,
    'photo_path', case when k.photo_path is null then c.photo_path end, 'registry_ref', case when k.registry_ref is null then c.registry_ref end));
  update horsegpt.animals a set barn_name = coalesce(a.barn_name, c.barn_name), breed = coalesce(a.breed, c.breed), sex = coalesce(a.sex, c.sex), color = coalesce(a.color, c.color),
         foal_year = coalesce(a.foal_year, c.foal_year), foaled_on = coalesce(a.foaled_on, c.foaled_on), sire = coalesce(a.sire, c.sire), dam = coalesce(a.dam, c.dam),
         markings = coalesce(a.markings, c.markings), photo_path = coalesce(a.photo_path, c.photo_path), registry_ref = coalesce(a.registry_ref, c.registry_ref)
   where a.id = p_kept and v_filled <> '{}'::jsonb;
  update horsegpt.animals a set audience = 'owner' where a.id = p_copy;
  insert into horsegpt.horse_merges (kept_id, copy_id, merged_by, moved, filled, was) values (p_kept, p_copy, v_me, v_moved, v_filled, jsonb_build_object('audience', c.audience)) returning id into v_id;
  return jsonb_build_object('id', v_id, 'moved', jsonb_array_length(v_moved), 'left', v_left);
end $$;

create or replace function horsegpt.horse_unmerge(p_merge uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); m horsegpt.horse_merges%rowtype; r jsonb; v_back int := 0;
begin
  select * into m from horsegpt.horse_merges x where x.id = p_merge and x.undone_at is null for update;
  if m.id is null or 2 <> (select count(*) from horsegpt.animals a where a.id in (m.kept_id, m.copy_id) and a.owner_id = v_me) then raise exception 'HG_NOT_ALLOWED: not yours to take apart' using errcode = '42501'; end if;
  perform set_config('horsegpt.merging', 'on', true);
  for r in select e.value from jsonb_array_elements(m.moved) e loop
    if horsegpt.horse_merge_move(r ->> 0, (r ->> 1)::uuid, m.kept_id, m.copy_id) then v_back := v_back + 1; end if;
  end loop;
  -- A blank that was filled goes blank again, unless somebody changed it since.
  update horsegpt.animals a set
    barn_name = case when a.barn_name::text = m.filled ->> 'barn_name' then null else a.barn_name end,
    breed = case when a.breed::text = m.filled ->> 'breed' then null else a.breed end,
    sex = case when a.sex::text = m.filled ->> 'sex' then null else a.sex end,
    color = case when a.color::text = m.filled ->> 'color' then null else a.color end,
    foal_year = case when a.foal_year::text = m.filled ->> 'foal_year' then null else a.foal_year end,
    foaled_on = case when a.foaled_on::text = m.filled ->> 'foaled_on' then null else a.foaled_on end,
    sire = case when a.sire::text = m.filled ->> 'sire' then null else a.sire end,
    dam = case when a.dam::text = m.filled ->> 'dam' then null else a.dam end,
    markings = case when a.markings::text = m.filled ->> 'markings' then null else a.markings end,
    photo_path = case when a.photo_path::text = m.filled ->> 'photo_path' then null else a.photo_path end,
    registry_ref = case when a.registry_ref::text = m.filled ->> 'registry_ref' then null else a.registry_ref end
   where a.id = m.kept_id and m.filled <> '{}'::jsonb;
  perform set_config('horsegpt.merging', '', true);
  update horsegpt.animals a set audience = m.was ->> 'audience' where a.id = m.copy_id;
  update horsegpt.horse_merges x set undone_at = now() where x.id = m.id;
  return v_back;
end $$;
revoke all on function horsegpt.horse_merge(uuid, uuid), horsegpt.horse_unmerge(uuid) from public, anon, authenticated;
grant execute on function horsegpt.horse_merge(uuid, uuid), horsegpt.horse_unmerge(uuid) to authenticated;

-- The copy leaves every horse list at once. Asked once per question, not once per horse; nobody else can open a copy, because it is closed to its owner alone.
create or replace function horsegpt.my_merged_copies()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.copy_id), '{}'::uuid[]) from horsegpt.horse_merges m join horsegpt.animals a on a.id = m.copy_id
   where m.undone_at is null and a.owner_id = (select auth.uid());
$$;
revoke all on function horsegpt.my_merged_copies() from public, anon, authenticated;
grant execute on function horsegpt.my_merged_copies() to authenticated;
create policy animals_not_a_copy on horsegpt.animals as restrictive for select to authenticated using (id <> all ((select horsegpt.my_merged_copies())::uuid[]));

alter table horsegpt.horse_merges enable row level security;
alter table horsegpt.horse_merges force row level security;
create policy horse_merges_select on horsegpt.horse_merges for select to authenticated using (exists (select 1 from horsegpt.animals a where a.id = kept_id and a.owner_id = (select auth.uid())));
revoke all on horsegpt.horse_merges from public, anon, authenticated;
grant select on horsegpt.horse_merges to authenticated;
grant select, insert, update, delete on horsegpt.horse_merges to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_merges', 'id', '{id}', 'document_artifact', 'horse_merge', null, null, 'merged_by', 'created_by', true, false, 'Two copies of one horse put together')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_merges__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A merge is about the horse that was kept', 'horse_merges', 'id', '{kept_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_merges_node after insert or delete or update of kept_id, merged_by on horsegpt.horse_merges for each row execute function core.sync_node_trigger();
