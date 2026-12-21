-- Lane 3 graph pathways. Additive.
-- Undo: supabase/undo/UNDO_20261221031100_lane3_pathways.sql

insert into core.graph_pathways
  (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, description)
values
  ('stablebook_owned_by', 'stablebook', 'joined', 'animal', 'stablebook', 'person', 'owned_by', true, 'Lane 3 stablebook pathway'),
  ('papertrail_documents', 'papertrail', 'joined', 'document_artifact', 'papertrail', 'animal', 'documents', true, 'Lane 3 papertrail pathway'),
  ('vetvault_certifies', 'vetvault', 'joined', 'health_compliance_cert', 'vetvault', 'animal', 'certifies', true, 'Lane 3 vetvault pathway'),
  ('barnboss_boarded_at', 'barnboss', 'joined', 'animal', 'barnboss', 'place_venue', 'boarded_at', true, 'Lane 3 barnboss pathway'),
  ('stallionrow_sired_by', 'stallionrow', 'joined', 'animal', 'stallionrow', 'animal', 'sired_by', true, 'Lane 3 stallionrow pathway'),
  ('daysheet_due_for', 'daysheet', 'joined', 'task_schedule_trip', 'daysheet', 'animal', 'due_for', true, 'Lane 3 daysheet pathway'),
  ('haulroute_hauled', 'haulroute', 'joined', 'task_schedule_trip', 'haulroute', 'animal', 'hauled', true, 'Lane 3 haulroute pathway'),
  ('ranchsky_weather', 'ranchsky', 'joined', 'place_venue', 'ranchsky', 'animal', 'forecast_for', true, 'Lane 3 ranchsky pathway'),
  ('herdbook_member_of', 'herdbook', 'joined', 'animal', 'herdbook', 'herd_or_lot', 'member_of', true, 'Lane 3 herdbook pathway'),
  ('acrebook_parcel', 'acrebook', 'joined', 'land_parcel_paddock', 'acrebook', 'place_venue', 'part_of', true, 'Lane 3 acrebook pathway'),
  ('hayfield_lot', 'hayfield', 'joined', 'land_parcel_paddock', 'hayfield', 'place_venue', 'grows_on', true, 'Lane 3 hayfield pathway'),
  ('homestead_place', 'homestead', 'joined', 'place_venue', 'homestead', 'person', 'lived_at', true, 'Lane 3 homestead pathway'),
  ('barnpets_animal', 'barnpets', 'joined', 'animal', 'barnpets', 'person', 'kept_by', true, 'Lane 3 barnpets pathway'),
  ('safehaven_case', 'safehaven', 'joined', 'animal', 'safehaven', 'organization', 'rescued_by', true, 'Lane 3 safehaven pathway'),
  ('ranchwatch_alert', 'ranchwatch', 'joined', 'device_sensor', 'ranchwatch', 'place_venue', 'watches', true, 'Lane 3 ranchwatch pathway'),
  ('barnkit_kept_at', 'barnkit', 'joined', 'equipment_vehicle', 'barnkit', 'place_venue', 'kept_at', true, 'Lane 3 barnkit pathway'),
  ('brandbook_mark', 'brandbook', 'joined', 'identity_genetic_record', 'brandbook', 'animal', 'brands', true, 'Lane 3 brandbook pathway')
on conflict (pathway_key) do nothing;
