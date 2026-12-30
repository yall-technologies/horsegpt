-- Undo for 20261226190000_horsegpt_health_messages_directory_joined.sql: the five functions as they were before Horse Health, Messages and Directory.
-- Run it before the undo files of the three apps. The one thing it does to saved rows is just below.
begin;
-- Health records, medicine plans and feed plans an owner keeps to themselves would open to the horse's people once these files are undone, so they are
-- set aside first, in a locked table nobody can read, with the owner's choices. Running 20261226190000 again puts them back.
-- Until then nobody sees them, the owner and the writer included. The table is only there while it holds something.
-- UNDO_20261226160100 and UNDO_20261226160000 run it again, for what was saved in between; the last one drops it.
create or replace function horsegpt_lockbox.health_set_aside()
returns void language plpgsql set search_path = '' as $aside$
declare v_watched boolean;
begin
  create table if not exists horsegpt_lockbox.health_aside (
    id uuid primary key default gen_random_uuid(),
    home text not null,
    row_id uuid not null,
    animal_id uuid references horsegpt.animals (id) on delete cascade,
    barn_id uuid references horsegpt.profiles (id) on delete cascade,
    writer_id uuid references auth.users (id) on delete cascade,
    owner_id uuid,           -- whose horse or barn it was: a new owner never gets it back by accident
    group_key text,          -- the group the owner kept, or null when the record itself said "only me"
    line jsonb not null,     -- the whole row
    linked jsonb not null default '{}',
    set_at timestamptz not null default now(),
    unique (home, row_id));
  create index if not exists health_aside_animal_idx on horsegpt_lockbox.health_aside (animal_id);
  create index if not exists health_aside_barn_idx on horsegpt_lockbox.health_aside (barn_id);
  create index if not exists health_aside_writer_idx on horsegpt_lockbox.health_aside (writer_id);
  alter table horsegpt_lockbox.health_aside enable row level security;
  alter table horsegpt_lockbox.health_aside force row level security;
  revoke all on horsegpt_lockbox.health_aside from public, anon, authenticated, service_role;
  lock table horsegpt.care_records, horsegpt.medication_plans, horsegpt.feed_plans, horsegpt.feed_items, horsegpt.feed_ticks, horsegpt.uploads, horsegpt.horse_field_settings, horsegpt.visibility_defaults in share row exclusive mode;

  -- What the owner, and Admin for everybody, chose for each group: the undo deletes those choices.
  insert into horsegpt_lockbox.health_aside as x (home, row_id, animal_id, owner_id, line)
  select 'horse_field_settings', s.row_uuid, s.animal_id, a.owner_id, to_jsonb(s) from horsegpt.horse_field_settings s join horsegpt.animals a on a.id = s.animal_id
   where s.group_key in ('medical', 'regimens', 'feed', 'papers', 'papers_badge')
  on conflict (home, row_id) do update set line = excluded.line, owner_id = excluded.owner_id;
  insert into horsegpt_lockbox.health_aside as x (home, row_id, line)
  select 'visibility_defaults', d.row_uuid, to_jsonb(d) from horsegpt.visibility_defaults d
   where (d.key in ('medical', 'regimens', 'feed', 'papers') and d.default_audience <> 'team') or (d.key = 'papers_badge' and d.default_audience <> 'public')
  on conflict (home, row_id) do update set line = excluded.line;

  -- Records: by their own box, or by their group. The groups are the ones health_group names, written out because that function goes first.
  insert into horsegpt_lockbox.health_aside as x (home, row_id, animal_id, barn_id, writer_id, owner_id, group_key, line, linked)
  select 'care_records', r.id, r.animal_id, r.barn_id, r.created_by,
         coalesce((select a.owner_id from horsegpt.animals a where a.id = r.animal_id), (select p.owner_id from horsegpt.profiles p where p.id = r.barn_id)),
         case when not k.only_me then g.key end, to_jsonb(r),
         jsonb_build_object(
           'calendar_occurrences', (select jsonb_agg(o.id) from horsegpt.calendar_occurrences o where o.record_id = r.id),
           'care_helper_asks', (select jsonb_agg(o.id) from horsegpt.care_helper_asks o where o.saved_record_id = r.id),
           'expenses', (select jsonb_agg(o.id) from horsegpt.expenses o where o.care_record_id = r.id),
           'invoice_lines', (select jsonb_agg(o.id) from horsegpt.invoice_lines o where o.care_record_id = r.id))
    from horsegpt.care_records r
    cross join lateral (select coalesce((to_jsonb(r) ->> 'only_me')::boolean, false) as only_me) k
    cross join lateral (select case when r.kind = 'medication_dose' then 'regimens' when r.kind in ('coggins', 'health_certificate', 'equine_passport') then 'papers'
                                    when r.area_code = 'feed' then 'feed' when horsegpt._area_sens(r.area_code) = 'health' then 'medical' end as key) g
   where k.only_me or (r.animal_id is not null and horsegpt.horse_field_audience(r.animal_id, g.key) = 'owner')
  on conflict (home, row_id) do update set line = excluded.line, linked = excluded.linked, animal_id = excluded.animal_id, owner_id = excluded.owner_id, group_key = excluded.group_key;

  -- What those records said before, and hidden records that were taken off: the undo drops the older words, and a file on one must stay out of ads afterwards.
  if to_regclass('horsegpt.care_record_history') is not null then
    insert into horsegpt_lockbox.health_aside as x (home, row_id, animal_id, writer_id, owner_id, group_key, line)
    select 'care_record_history', h.id, h.animal_id, h.written_by, (select a.owner_id from horsegpt.animals a where a.id = h.animal_id),
           case when not k.only_me and horsegpt.horse_field_audience(h.animal_id, g.key) = 'owner' then g.key end, to_jsonb(h)
      from horsegpt.care_record_history h
      cross join lateral (select coalesce((h.before ->> 'only_me')::boolean, false) as only_me) k
      cross join lateral (select case when h.before ->> 'kind' = 'medication_dose' then 'regimens' when h.before ->> 'kind' in ('coggins', 'health_certificate', 'equine_passport') then 'papers'
                                      when h.area_code = 'feed' then 'feed' when horsegpt._area_sens(h.area_code) = 'health' then 'medical' end as key) g
     where exists (select 1 from horsegpt_lockbox.health_aside r where r.home = 'care_records' and r.row_id = h.record_id)
        or (h.action = 'removed' and h.put_back_at is null and (k.only_me or (h.animal_id is not null and horsegpt.horse_field_audience(h.animal_id, g.key) = 'owner')))
    on conflict (home, row_id) do update set line = excluded.line, animal_id = excluded.animal_id, owner_id = excluded.owner_id, group_key = excluded.group_key;
  end if;

  -- An ad that shows a horse's papers lists every file on the horse. A file of a hidden record leaves the horse for now; whoever put it up still has it.
  insert into horsegpt_lockbox.health_aside as x (home, row_id, animal_id, writer_id, owner_id, line)
  select 'uploads', u.id, u.animal_id, u.owner_id, a.owner_id, jsonb_build_object('file_path', u.file_path)
    from horsegpt.uploads u join horsegpt.animals a on a.id = u.animal_id
   where exists (select 1 from horsegpt_lockbox.health_aside r where r.animal_id = u.animal_id
                    and ((r.home = 'care_records' and (r.line -> 'file_paths' ? u.file_path or u.file_path = r.line -> 'details' ->> 'filePath'))
                      or (r.home = 'care_record_history' and (r.line -> 'before' -> 'file_paths' ? u.file_path or u.file_path = r.line -> 'before' -> 'details' ->> 'filePath'))))
  on conflict (home, row_id) do update set animal_id = excluded.animal_id, owner_id = excluded.owner_id;
  alter table horsegpt.uploads disable trigger uploads_guard;
  update horsegpt.uploads u set animal_id = null from horsegpt_lockbox.health_aside x where x.home = 'uploads' and x.row_id = u.id and u.animal_id = x.animal_id;
  alter table horsegpt.uploads enable trigger uploads_guard;

  insert into horsegpt_lockbox.health_aside as x (home, row_id, animal_id, writer_id, owner_id, group_key, line)
  select 'medication_plans', m.id, m.animal_id, m.created_by, a.owner_id, 'regimens', to_jsonb(m)
    from horsegpt.medication_plans m join horsegpt.animals a on a.id = m.animal_id where horsegpt.horse_field_audience(m.animal_id, 'regimens') = 'owner'
  on conflict (home, row_id) do update set line = excluded.line, animal_id = excluded.animal_id, owner_id = excluded.owner_id;
  insert into horsegpt_lockbox.health_aside as x (home, row_id, animal_id, writer_id, owner_id, group_key, line, linked)
  select 'feed_plans', f.id, f.animal_id, f.created_by, a.owner_id, 'feed', to_jsonb(f),
         jsonb_build_object('feed_items', (select jsonb_agg(to_jsonb(i)) from horsegpt.feed_items i where i.plan_id = f.id),
                            'feed_ticks', (select jsonb_agg(to_jsonb(t)) from horsegpt.feed_ticks t where t.plan_id = f.id))
    from horsegpt.feed_plans f join horsegpt.animals a on a.id = f.animal_id where horsegpt.horse_field_audience(f.animal_id, 'feed') = 'owner'
  on conflict (home, row_id) do update set line = excluded.line, linked = excluded.linked, animal_id = excluded.animal_id, owner_id = excluded.owner_id;

  -- Setting a record aside isn't taking it off: the older-words list gets no line for it.
  v_watched := exists (select 1 from pg_catalog.pg_trigger t where t.tgrelid = 'horsegpt.care_records'::regclass and t.tgname = 'care_records_keep_removed');
  if v_watched then alter table horsegpt.care_records disable trigger care_records_keep_removed; end if;
  delete from horsegpt.care_records r using horsegpt_lockbox.health_aside x where x.home = 'care_records' and x.row_id = r.id;
  if v_watched then alter table horsegpt.care_records enable trigger care_records_keep_removed; end if;
  delete from horsegpt.medication_plans m using horsegpt_lockbox.health_aside x where x.home = 'medication_plans' and x.row_id = m.id;
  delete from horsegpt.feed_plans f using horsegpt_lockbox.health_aside x where x.home = 'feed_plans' and x.row_id = f.id;
  if not exists (select 1 from horsegpt_lockbox.health_aside) then drop table horsegpt_lockbox.health_aside; end if;
end $aside$;
revoke all on function horsegpt_lockbox.health_set_aside() from public, anon, authenticated, service_role;
select horsegpt_lockbox.health_set_aside();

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
    else return false;
  end case;
  return coalesce(v_now = p_to, false);
exception when unique_violation or check_violation or invalid_parameter_value then return false;
end $$;
revoke all on function horsegpt.horse_merge_lines(uuid), horsegpt.horse_merge_move(text, uuid, uuid, uuid) from public, anon, authenticated;

create or replace FUNCTION horsegpt.horse_merge_busy(p_animal uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION horsegpt.my_data_export()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) - 'invite_id' from horsegpt.accounts a where a.user_id = v_me),
    'login_email', (select u.email from auth.users u where u.id = v_me),
    'setup_answers', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.setup_answers s where s.user_id = v_me), '[]'),
    'add_later', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.add_later s where s.user_id = v_me), '[]'),
    'pages', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.profiles p where p.owner_id = v_me), '[]'),
    'horses', coalesce((select jsonb_agg(to_jsonb(an)) from horsegpt.animals an where an.owner_id = v_me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(f) - 'follower') from horsegpt.follows f where f.follower = v_me), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.posts p where p.author = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from horsegpt.post_comments c where c.author = v_me), '[]'),
    'saved_posts', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.post_saves s where s.user_id = v_me), '[]'),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'people', (select jsonb_agg(horsegpt.display_name(lp.user_id)) from horsegpt.social_list_people lp where lp.list_id = l.id))) from horsegpt.social_lists l where l.owner_id = v_me), '[]'),
    'feed_choices', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id') from horsegpt.feed_choices c where c.user_id = v_me), '[]'),
    'poll_votes', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_votes v where v.user_id = v_me), '[]'),
    'posts_seen', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_views v where v.user_id = v_me), '[]'),
    'invites_sent', coalesce((select jsonb_agg(to_jsonb(i)) from horsegpt.my_invites() i), '[]'),
    'private_notes', coalesce((select jsonb_agg(to_jsonb(n) - 'link_id') from horsegpt_lockbox.private_notes n where n.link_id = v_link), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'created_at', c.created_at,
                 'messages', (select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at)
                              from horsegpt_lockbox.messages m where m.conversation_id = c.id)))
               from horsegpt_lockbox.conversations c where c.link_id = v_link), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(ch)) from horsegpt.my_children() ch), '[]'))
  -- What Cash, My Horses, Results and the feed keep. On a shared horse: what I wrote. On my own horse: everything on it, but not what an earlier owner wrote on its tag, cards and alerts or was sent about it.
  || jsonb_build_object(
    'money_requests', coalesce((select jsonb_agg(to_jsonb(q) - 'idempotency_key' || jsonb_build_object('asked_by', horsegpt.display_name(q.asker_id), 'asked', horsegpt.display_name(q.payer_id))) from horsegpt.cash_requests q where v_me in (q.asker_id, q.payer_id)), '[]'),
    'bills_split', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.cash_splits x where x.owner_id = v_me), '[]'),
    'money_sent_and_received', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', horsegpt.display_name(c.from_owner_id), 'to', horsegpt.display_name(c.to_owner_id), 'kind', c.kind, 'amount_cents', c.amount_cents, 'note', c.note, 'status', c.status, 'at', c.created_at)) from horsegpt.cash_transfers c where v_me in (c.from_owner_id, c.to_owner_id)), '[]'),
    'horse_milestones', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_milestones x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_life', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_life x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_tags', coalesce((select jsonb_agg(case when horsegpt.horse_held_by(x.animal_id, x.saved_by, 3) then to_jsonb(x) else to_jsonb(x) - array['note', 'contact_ids', 'vet_ids', 'picks_hidden', 'saved_by'] end) from horsegpt.horse_tags x where exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_tag_notes', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.horse_tag_notes x where x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_alerts', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_alerts x where (x.created_by = v_me or (horsegpt.horse_alert_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_heights', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_heights x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_id_photos', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_id_photos x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('horses', (select jsonb_agg(i.animal_id) from horsegpt.horse_list_items i where i.list_id = x.id))) from horsegpt.horse_lists x where x.user_id = v_me), '[]'),
    'horse_cards', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_cards x where (x.created_by = v_me or (horsegpt.horse_card_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_page_visits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_views x where (exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_people_contacts', coalesce((select jsonb_agg(to_jsonb(x) - 'saved_by') from horsegpt_lockbox.horse_person_contacts x where x.saved_by = v_me), '[]'),
    'horse_dna_tests', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_dna_tests x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_record_answers', coalesce((select jsonb_agg(to_jsonb(x) - 'answered_by') from horsegpt.horse_record_answers x where x.answered_by = v_me), '[]'),
    'horse_result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'tied_by') from horsegpt.horse_result_videos x where x.tied_by = v_me), '[]'),
    'horse_video_links', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_video_links x where (x.added_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_quiet_reminders', coalesce((select jsonb_agg(to_jsonb(x) - 'stopped_by') from horsegpt.horse_quiet_events x where x.stopped_by = v_me), '[]'),
    'horse_merges', coalesce((select jsonb_agg(to_jsonb(x) - 'merged_by') from horsegpt.horse_merges x where x.merged_by = v_me), '[]'),
    'result_marks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_marks x where x.user_id = v_me), '[]'),
    'result_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_votes x where x.user_id = v_me), '[]'),
    'result_favorites', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_favorites x where x.user_id = v_me), '[]'),
    'result_follows', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'seen_keys' - 'told_keys') from horsegpt.result_follows x where x.user_id = v_me), '[]'),
    'result_guesses', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_guesses x where x.user_id = v_me), '[]'),
    'result_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.result_challenges x where x.owner_id = v_me), '[]'),
    'result_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_challenge_entries x where x.user_id = v_me), '[]'),
    'result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_videos x where x.user_id = v_me), '[]'),
    'contact_shared_with', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.follow_contacts x where x.user_id = v_me), '[]'),
    'feed_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_prefs x where x.user_id = v_me), '[]'),
    'comment_likes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.comment_likes x where x.user_id = v_me), '[]'),
    'post_edits', coalesce((select jsonb_agg(to_jsonb(e)) from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where p.author = v_me), '[]'),
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'))
  || horsegpt.racing_my_data();
end $function$;

create or replace function horsegpt.photo_open(p_name text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select split_part(coalesce(p_name, ''), '/', 1) = (select auth.uid())::text
      or horsegpt.photo_on_member(p_name)
      or exists (select 1 from horsegpt.animals a where a.photo_path = p_name)
      or exists (select 1 from horsegpt.animal_photos p where p.path = p_name)
      or exists (select 1 from horsegpt.profiles p where p.photo_path = p_name)
      or exists (select 1 from horsegpt.fundraisers f where f.photo_path = p_name)
      or exists (select 1 from horsegpt.rehoming_listings r where r.photo_path = p_name)
      or exists (select 1 from horsegpt.events e where e.flyer_path = p_name)
      or exists (select 1 from horsegpt.events e where e.venue_map_path = p_name)
      or exists (select 1 from horsegpt.event_sponsors s where s.logo_path = p_name)
      or exists (select 1 from horsegpt.horse_alerts_open() x where x.photo = p_name);
$$;
commit;
