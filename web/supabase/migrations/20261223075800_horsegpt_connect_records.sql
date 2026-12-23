-- Turns the links on: which table each pathway reads, the triggers that keep it current, and one pass over the records
-- already saved. No member record is changed; only the register (ident.things) and its links (core.graph_edges).
-- Undo: web/supabase/undo/UNDO_20261223075800_horsegpt_connect_records.sql

-- Pathways that existed but had nothing behind them.
update core.graph_pathways p
   set source_table = v.t, from_column = v.f, to_columns = v.c, key_columns = coalesce(v.k, '{id}'), match_row = v.m, start_column = v.s,
       valid_months = v.months, skip_result = v.skip, enabled = true, updated_at = now()
  from (values
    ('my_horses_ridden_by', 'animal_ties', 'animal_id', '{party_user_id,party_profile_id}'::text[], null::text[], '{"role":"rider","status":"active"}'::jsonb, 'start_date', null::integer, null::text),
    ('riding_train', 'animal_ties', 'animal_id', '{party_user_id,party_profile_id}', null, '{"role":"trainer","status":"active"}', 'start_date', null, null),
    ('stablebook_owned_by', 'animal_ties', 'animal_id', '{party_user_id,party_profile_id}', null, '{"role":"co_owner","status":"active"}', 'start_date', null, null),
    ('barn_boarded_at', 'barn_horses', 'animal_id', '{barn_id}', '{barn_id,animal_id,started_on}', null, 'started_on', null, null),
    ('barnboss_boarded_at', 'animal_ties', 'animal_id', '{party_profile_id}', null, '{"role":"lives_at","status":"active"}', 'start_date', null, null),
    ('breeding_sire', 'animal_parentage', 'animal_id', '{parent_animal_id}', '{animal_id,side}', '{"side":"sire"}', null, null, null),
    ('breeding_dam', 'animal_parentage', 'parent_animal_id', '{animal_id}', '{animal_id,side}', '{"side":"dam"}', null, null, null),
    ('events_entry', 'entries', 'id', '{event_id}', null, null, null, null, null),
    ('results_run', 'results', 'id', '{animal_id}', null, null, null, null, null),
    ('vetvault_certifies', 'care_records', 'id', '{animal_id}', null, '{"kind":"coggins"}', 'occurred_on', 12, 'positive|pending|suspect|inconclusive'),
    ('uploads_doc', 'uploads', 'id', '{animal_id}', null, null, null, null, null),
    ('market_listing', 'listings', 'id', '{animal_id}', null, null, null, null, null),
    ('travel_trip', 'trips', 'id', '{animal_ids}', null, null, null, null, null),
    ('today_task', 'calendar_events', 'id', '{animal_id}', null, null, null, null, null),
    ('breeding_event', 'breedings', 'id', '{mare_animal_id,stallion_animal_id}', null, null, null, null, null),
    ('team_role', 'barn_members', 'user_id', '{barn_id}', null, null, 'accepted_at', null, null),
    ('place_parcel', 'barn_places', 'id', '{barn_id}', null, null, null, null, null),
    ('equipment', 'equipment', 'id', '{barn_id}', null, null, null, null, null)
  ) as v(key, t, f, c, k, m, s, months, skip)
 where p.pathway_key = v.key;

insert into core.graph_pathways
  (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, description,
   source_table, from_column, to_columns, match_row, start_column)
select v.key, v.app, 'saved', v.from_type, v.to_app, v.to_type, v.rel, true, v.about, v.t, v.f, v.c, v.m, v.s
  from (values
    ('horse_bred_by', 'my-horses', 'animal', 'accounts-signin', 'person', 'bred_by', 'Who bred the horse', 'animal_ties', 'animal_id', '{party_user_id,party_profile_id}'::text[], '{"role":"breeder","status":"active"}'::jsonb, 'start_date'),
    ('horse_leased_by', 'my-horses', 'animal', 'accounts-signin', 'person', 'leased_by', 'Who leases the horse', 'animal_ties', 'animal_id', '{party_user_id,party_profile_id}', '{"role":"lessee","status":"active"}', 'start_date'),
    ('horse_treated_by', 'horse-health', 'animal', 'accounts-signin', 'person', 'treated_by', 'The horse''s vet', 'animal_ties', 'animal_id', '{party_user_id,party_profile_id}', '{"role":"vet","status":"active"}', 'start_date'),
    ('horse_cared_by', 'barn-manager', 'animal', 'accounts-signin', 'person', 'cared_by', 'Who cares for the horse', 'animal_ties', 'animal_id', '{party_user_id,party_profile_id}', '{"role":"care","status":"active"}', 'start_date'),
    ('horse_managed_by', 'barn-manager', 'animal', 'accounts-signin', 'person', 'managed_by', 'The horse''s barn manager', 'animal_ties', 'animal_id', '{party_user_id,party_profile_id}', '{"role":"barn_manager","status":"active"}', 'start_date'),
    ('horse_represented_by', 'marketplace', 'animal', 'accounts-signin', 'person', 'represented_by', 'The horse''s agent', 'animal_ties', 'animal_id', '{party_user_id,party_profile_id}', '{"role":"agent","status":"active"}', 'start_date'),
    ('stallion_stands_at', 'stallionrow', 'animal', 'directory-services', 'organization', 'stands_at', 'Where the stallion stands', 'animal_ties', 'animal_id', '{party_profile_id}', '{"role":"standing_location","status":"active"}', 'start_date'),
    ('producer_same_as', 'producer-office', 'organization', 'directory-services', 'organization', 'same_as', 'A producer and the page they built', 'producer_applications', 'id', '{profile_id}', '{"status":"approved"}', null),
    ('provider_same_as', 'directory-services', 'organization', 'accounts-signin', 'person', 'same_as', 'A saved contact and its member or page', 'providers', 'id', '{member_user_id,source_profile_id}', null, null),
    ('class_part_of', 'events-entries', 'event_show', 'events-entries', 'event_show', 'part_of', 'A class at a show', 'classes', 'id', '{event_id}', null, null),
    ('entry_class', 'events-entries', 'entry_run_result', 'events-entries', 'event_show', 'entered_in', 'The class an entry is in', 'entries', 'id', '{class_id}', null, null),
    ('entry_horse', 'events-entries', 'entry_run_result', 'my-horses', 'animal', 'ran_as', 'The horse on an entry', 'entries', 'id', '{animal_id}', null, null),
    ('entry_rider', 'events-entries', 'entry_run_result', 'directory-services', 'person', 'ridden_by', 'The rider on an entry', 'entries', 'id', '{rider_profile_id}', null, null),
    ('result_event', 'results-standings', 'entry_run_result', 'events-entries', 'event_show', 'competed_at', 'The show and class a result is from', 'results', 'id', '{event_id,class_id}', null, null),
    ('result_rider', 'results-standings', 'entry_run_result', 'directory-services', 'person', 'ridden_by', 'The rider on a result', 'results', 'id', '{rider_profile_id}', null, null),
    ('result_entry', 'results-standings', 'entry_run_result', 'events-entries', 'entry_run_result', 'result_of', 'The entry a result belongs to', 'results', 'id', '{entry_id}', null, null),
    ('care_about', 'vetvault', 'health_compliance_cert', 'my-horses', 'animal', 'about', 'A care record and its horse or barn', 'care_records', 'id', '{animal_id,barn_id}', null, null),
    ('care_provider', 'vetvault', 'health_compliance_cert', 'directory-services', 'organization', 'treated_by', 'The vet or farrier on a care record', 'care_records', 'id', '{provider_id}', null, null),
    ('training_about', 'riding-training', 'task_schedule_trip', 'my-horses', 'animal', 'about', 'A ride and its horse', 'training_logs', 'id', '{animal_id}', null, null),
    ('trip_event', 'travel-hauling', 'task_schedule_trip', 'events-entries', 'event_show', 'going_to', 'The show a trip goes to', 'trips', 'id', '{event_ref}', null, null),
    ('breeding_foal', 'breeding-stallions', 'breeding_event', 'my-horses', 'animal', 'produced_foal', 'The foal from a breeding', 'breedings', 'id', '{foal_animal_id}', null, null),
    ('listing_page', 'marketplace', 'listing_offer_order', 'directory-services', 'organization', 'sold_by', 'The business page a listing is sold by', 'listings', 'id', '{profile_id}', null, null),
    ('expense_about', 'money', 'financial_ledger_entry', 'my-horses', 'animal', 'about', 'What an expense was for', 'expenses', 'id', '{animal_id,barn_id,care_record_id}', null, null),
    ('invoice_client', 'money', 'financial_ledger_entry', 'accounts-signin', 'person', 'billed_to', 'Who a barn invoice is for', 'client_invoices', 'id', '{client_user_id}', null, null),
    ('member_follows', 'social-feed', 'person', 'accounts-signin', 'person', 'follows', 'Who a member follows', 'follows', 'follower', '{target_id}', '{"is_private":false}', null)
  ) as v(key, app, from_type, to_app, to_type, rel, about, t, f, c, m, s)
on conflict (pathway_key) do nothing;

-- Goes over every saved row of one table. Written out table by table: the pipeline allows no SQL built at run time.
create or replace function core.sync_row(p_table text, p_row jsonb, p_nodes boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_nodes then perform core.register_node(p_table, p_row); else perform core.sync_links(p_table, p_row, false); end if;
end $$;
create or replace function core.sync_table(p_table text, p_nodes boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_table = 'animal_parentage' then perform core.sync_row('animal_parentage', to_jsonb(r), p_nodes) from horsegpt.animal_parentage r;
  elsif p_table = 'animal_ties' then perform core.sync_row('animal_ties', to_jsonb(r), p_nodes) from horsegpt.animal_ties r;
  elsif p_table = 'barn_horses' then perform core.sync_row('barn_horses', to_jsonb(r), p_nodes) from horsegpt.barn_horses r;
  elsif p_table = 'barn_members' then perform core.sync_row('barn_members', to_jsonb(r), p_nodes) from horsegpt.barn_members r;
  elsif p_table = 'barn_places' then perform core.sync_row('barn_places', to_jsonb(r), p_nodes) from horsegpt.barn_places r;
  elsif p_table = 'breedings' then perform core.sync_row('breedings', to_jsonb(r), p_nodes) from horsegpt.breedings r;
  elsif p_table = 'calendar_events' then perform core.sync_row('calendar_events', to_jsonb(r), p_nodes) from horsegpt.calendar_events r;
  elsif p_table = 'care_records' then perform core.sync_row('care_records', to_jsonb(r), p_nodes) from horsegpt.care_records r;
  elsif p_table = 'classes' then perform core.sync_row('classes', to_jsonb(r), p_nodes) from horsegpt.classes r;
  elsif p_table = 'client_invoices' then perform core.sync_row('client_invoices', to_jsonb(r), p_nodes) from horsegpt.client_invoices r;
  elsif p_table = 'entries' then perform core.sync_row('entries', to_jsonb(r), p_nodes) from horsegpt.entries r;
  elsif p_table = 'equipment' then perform core.sync_row('equipment', to_jsonb(r), p_nodes) from horsegpt.equipment r;
  elsif p_table = 'expenses' then perform core.sync_row('expenses', to_jsonb(r), p_nodes) from horsegpt.expenses r;
  elsif p_table = 'follows' then perform core.sync_row('follows', to_jsonb(r), p_nodes) from horsegpt.follows r;
  elsif p_table = 'goals' then perform core.sync_row('goals', to_jsonb(r), p_nodes) from horsegpt.goals r;
  elsif p_table = 'groups' then perform core.sync_row('groups', to_jsonb(r), p_nodes) from horsegpt.groups r;
  elsif p_table = 'learn_courses' then perform core.sync_row('learn_courses', to_jsonb(r), p_nodes) from horsegpt.learn_courses r;
  elsif p_table = 'listings' then perform core.sync_row('listings', to_jsonb(r), p_nodes) from horsegpt.listings r;
  elsif p_table = 'memberships' then perform core.sync_row('memberships', to_jsonb(r), p_nodes) from horsegpt.memberships r;
  elsif p_table = 'posts' then perform core.sync_row('posts', to_jsonb(r), p_nodes) from horsegpt.posts r;
  elsif p_table = 'producer_applications' then perform core.sync_row('producer_applications', to_jsonb(r), p_nodes) from horsegpt.producer_applications r;
  elsif p_table = 'programs' then perform core.sync_row('programs', to_jsonb(r), p_nodes) from horsegpt.programs r;
  elsif p_table = 'providers' then perform core.sync_row('providers', to_jsonb(r), p_nodes) from horsegpt.providers r;
  elsif p_table = 'results' then perform core.sync_row('results', to_jsonb(r), p_nodes) from horsegpt.results r;
  elsif p_table = 'training_logs' then perform core.sync_row('training_logs', to_jsonb(r), p_nodes) from horsegpt.training_logs r;
  elsif p_table = 'trips' then perform core.sync_row('trips', to_jsonb(r), p_nodes) from horsegpt.trips r;
  elsif p_table = 'unclaimed_events' then perform core.sync_row('unclaimed_events', to_jsonb(r), p_nodes) from horsegpt.unclaimed_events r;
  elsif p_table = 'uploads' then perform core.sync_row('uploads', to_jsonb(r), p_nodes) from horsegpt.uploads r;
  else raise exception 'No records are connected from %', p_table using errcode = '42P01';
  end if;
end $$;
create or replace function core.pathway_switched_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform core.sync_table(new.source_table, false);
  return null;
end $$;
revoke all on function core.sync_row(text, jsonb, boolean) from public, anon, authenticated;
revoke all on function core.sync_table(text, boolean) from public, anon, authenticated;
revoke all on function core.pathway_switched_trigger() from public, anon, authenticated;

-- One trigger on every table that makes nodes or links.
create trigger animal_parentage_node after insert or update or delete on horsegpt.animal_parentage
  for each row execute function core.sync_node_trigger();
create trigger animal_ties_node after insert or update or delete on horsegpt.animal_ties
  for each row execute function core.sync_node_trigger();
create trigger barn_horses_node after insert or update or delete on horsegpt.barn_horses
  for each row execute function core.sync_node_trigger();
create trigger barn_members_node after insert or update or delete on horsegpt.barn_members
  for each row execute function core.sync_node_trigger();
create trigger barn_places_node after insert or update or delete on horsegpt.barn_places
  for each row execute function core.sync_node_trigger();
create trigger breedings_node after insert or update or delete on horsegpt.breedings
  for each row execute function core.sync_node_trigger();
create trigger calendar_events_node after insert or update or delete on horsegpt.calendar_events
  for each row execute function core.sync_node_trigger();
create trigger care_records_node after insert or update or delete on horsegpt.care_records
  for each row execute function core.sync_node_trigger();
create trigger classes_node after insert or update or delete on horsegpt.classes
  for each row execute function core.sync_node_trigger();
create trigger client_invoices_node after insert or update or delete on horsegpt.client_invoices
  for each row execute function core.sync_node_trigger();
create trigger entries_node after insert or update or delete on horsegpt.entries
  for each row execute function core.sync_node_trigger();
create trigger equipment_node after insert or update or delete on horsegpt.equipment
  for each row execute function core.sync_node_trigger();
create trigger expenses_node after insert or update or delete on horsegpt.expenses
  for each row execute function core.sync_node_trigger();
create trigger follows_node after insert or update or delete on horsegpt.follows
  for each row execute function core.sync_node_trigger();
create trigger goals_node after insert or update or delete on horsegpt.goals
  for each row execute function core.sync_node_trigger();
create trigger groups_node after insert or update or delete on horsegpt.groups
  for each row execute function core.sync_node_trigger();
create trigger learn_courses_node after insert or update or delete on horsegpt.learn_courses
  for each row execute function core.sync_node_trigger();
create trigger listings_node after insert or update or delete on horsegpt.listings
  for each row execute function core.sync_node_trigger();
create trigger memberships_node after insert or update or delete on horsegpt.memberships
  for each row execute function core.sync_node_trigger();
create trigger posts_node after insert or update or delete on horsegpt.posts
  for each row execute function core.sync_node_trigger();
create trigger producer_applications_node after insert or update or delete on horsegpt.producer_applications
  for each row execute function core.sync_node_trigger();
create trigger programs_node after insert or update or delete on horsegpt.programs
  for each row execute function core.sync_node_trigger();
create trigger providers_node after insert or update or delete on horsegpt.providers
  for each row execute function core.sync_node_trigger();
create trigger results_node after insert or update or delete on horsegpt.results
  for each row execute function core.sync_node_trigger();
create trigger training_logs_node after insert or update or delete on horsegpt.training_logs
  for each row execute function core.sync_node_trigger();
create trigger trips_node after insert or update or delete on horsegpt.trips
  for each row execute function core.sync_node_trigger();
create trigger unclaimed_events_node after insert or update or delete on horsegpt.unclaimed_events
  for each row execute function core.sync_node_trigger();
create trigger uploads_node after insert or update or delete on horsegpt.uploads
  for each row execute function core.sync_node_trigger();
create trigger producer_applications_shows after insert or update of status, profile_id on horsegpt.producer_applications
  for each row execute function core.producer_changed_trigger();
create trigger graph_pathways_switched after update of enabled on core.graph_pathways
  for each row when (old.enabled is distinct from new.enabled and new.source_table is not null)
  execute function core.pathway_switched_trigger();

-- The records already saved: every node first, then the links between them.
select core.sync_table(n.home_table, true) from core.node_sources n order by n.home_table;
select core.register_home('events', to_jsonb(e)) from horsegpt.events e;
select core.sync_table(s.source_table, false)
  from (select distinct source_table from core.graph_pathways where source_table is not null order by 1) s;
