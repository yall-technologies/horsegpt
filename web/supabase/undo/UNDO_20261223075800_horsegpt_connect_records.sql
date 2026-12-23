-- Undo for 20261223075800_horsegpt_connect_records.sql: takes the triggers off, removes the links and nodes it made, resets the pathways.
drop trigger if exists animal_parentage_node on horsegpt.animal_parentage;
drop trigger if exists animal_ties_node on horsegpt.animal_ties;
drop trigger if exists barn_horses_node on horsegpt.barn_horses;
drop trigger if exists barn_members_node on horsegpt.barn_members;
drop trigger if exists barn_places_node on horsegpt.barn_places;
drop trigger if exists breedings_node on horsegpt.breedings;
drop trigger if exists calendar_events_node on horsegpt.calendar_events;
drop trigger if exists care_records_node on horsegpt.care_records;
drop trigger if exists classes_node on horsegpt.classes;
drop trigger if exists client_invoices_node on horsegpt.client_invoices;
drop trigger if exists entries_node on horsegpt.entries;
drop trigger if exists equipment_node on horsegpt.equipment;
drop trigger if exists expenses_node on horsegpt.expenses;
drop trigger if exists follows_node on horsegpt.follows;
drop trigger if exists goals_node on horsegpt.goals;
drop trigger if exists groups_node on horsegpt.groups;
drop trigger if exists learn_courses_node on horsegpt.learn_courses;
drop trigger if exists listings_node on horsegpt.listings;
drop trigger if exists memberships_node on horsegpt.memberships;
drop trigger if exists posts_node on horsegpt.posts;
drop trigger if exists producer_applications_node on horsegpt.producer_applications;
drop trigger if exists programs_node on horsegpt.programs;
drop trigger if exists providers_node on horsegpt.providers;
drop trigger if exists results_node on horsegpt.results;
drop trigger if exists training_logs_node on horsegpt.training_logs;
drop trigger if exists trips_node on horsegpt.trips;
drop trigger if exists unclaimed_events_node on horsegpt.unclaimed_events;
drop trigger if exists uploads_node on horsegpt.uploads;
drop trigger if exists producer_applications_shows on horsegpt.producer_applications;
drop trigger if exists graph_pathways_switched on core.graph_pathways;
delete from core.graph_edges e where e.metadata ? 'link_key'
   or exists (select 1 from ident.things t join core.node_sources n on t.home_table = 'horsegpt.' || n.home_table
               where t.thing_uuid in (e.from_uuid, e.to_uuid));
delete from ident.things t using core.node_sources n where t.home_table = 'horsegpt.' || n.home_table;
delete from core.graph_pathways where source_table is not null and source_event = 'saved';
update core.graph_pathways set enabled = false, updated_at = now()
 where pathway_key in ('riding_train', 'uploads_doc', 'market_listing', 'travel_trip', 'today_task', 'breeding_event', 'team_role', 'place_parcel', 'equipment');
update core.graph_pathways set source_table = null, from_column = null, to_columns = null, key_columns = '{id}', match_row = null,
       start_column = null, valid_months = null, skip_result = null where source_table is not null;
drop function if exists core.pathway_switched_trigger();
drop function if exists core.sync_table(text, boolean);
drop function if exists core.sync_row(text, jsonb, boolean);
