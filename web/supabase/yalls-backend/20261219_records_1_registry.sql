-- Add-only (Dec 19 2026): complete records, part 1 of 3. A new schema "records" in yalls-backend.
-- One shared field list for every kind of record (place, event, producer, horse, person), the map from every
-- source column into it, how much each source is trusted per field, and the per-field "which value wins" rule.
-- All of it is rows, edited later in Admin Studio, with every change logged (the database is the rules).
-- Reads raw.*, barrel_db.*, pipeline.* only; writes nothing outside records. Undo: UNDO_20261219_records.sql.

create schema if not exists records;

create table records.settings (
  key text primary key, value numeric not null, note text not null,
  updated_by text not null default 'seed', updated_at timestamptz not null default now());

insert into records.settings (key, value, note) values
  ('place_auto_link_min', 0.95, 'two venue spellings with a name score at or above this become one place on their own'),
  ('place_review_min', 0.60, 'name score at or above this (below auto) waits on the Admin Studio review list'),
  ('suggest_min_share', 0.50, 'a guess (e.g. the usual venue in that town) is offered only if it covers this share of known events there'),
  ('suggest_min_events', 2, 'a guess needs at least this many events behind it'),
  ('member_answer_trust', 0.70, 'trust given to a member''s answer to a missing-field ask'),
  ('owner_answer_trust', 0.90, 'trust given to the claimed owner''s or producer''s own answer');

-- The shared field list: the union of every column any source has, per kind of record.
create table records.fields (
  entity_kind text not null check (entity_kind in ('place', 'event', 'producer', 'horse', 'person')),
  field_key text not null, label text not null, data_type text not null default 'text',
  needed_for_complete boolean not null default false, ask_who text not null default 'any member'
  check (ask_who in ('owner', 'producer', 'any member', 'nobody')),
  ask_prompt text, valid_pattern text, ai_can_suggest boolean not null default true, sort integer not null default 100,
  updated_by text not null default 'seed', updated_at timestamptz not null default now(),
  primary key (entity_kind, field_key));

insert into records.fields (entity_kind, field_key, label, needed_for_complete, ask_who, ask_prompt, sort) values
  ('place', 'name', 'Venue name', true, 'producer', 'What is the name of the arena or event center?', 10),
  ('place', 'street', 'Street address', true, 'producer', 'What is the street address?', 20),
  ('place', 'city', 'City', true, 'producer', 'What town is it in?', 30),
  ('place', 'state', 'State or province', true, 'producer', 'What state or province?', 40),
  ('place', 'zip', 'ZIP or postal code', true, 'producer', 'What is the ZIP code?', 50),
  ('place', 'country', 'Country', false, 'producer', null, 60),
  ('place', 'arena', 'Arena inside the venue', false, 'producer', 'Which arena inside the venue?', 70),
  ('place', 'website', 'Venue website', false, 'any member', 'Does the venue have a website?', 80),
  ('place', 'phone', 'Venue phone', false, 'any member', null, 90),
  ('event', 'name', 'Event name', true, 'producer', null, 10),
  ('event', 'start_date', 'Start date', true, 'producer', null, 20),
  ('event', 'end_date', 'End date', false, 'producer', null, 30),
  ('event', 'venue', 'Venue', true, 'producer', 'Where was it held?', 40),
  ('event', 'producer', 'Producer', true, 'producer', 'Who put on this event?', 50),
  ('event', 'association', 'Association or sanction', false, 'producer', null, 60),
  ('event', 'discipline', 'Discipline', false, 'producer', null, 70),
  ('event', 'entry_fee', 'Entry fee', false, 'producer', null, 80),
  ('event', 'added_money', 'Added money', false, 'producer', null, 90),
  ('event', 'total_paid_out', 'Total paid out', false, 'producer', null, 100),
  ('event', 'total_entries', 'Total entries', false, 'producer', null, 110),
  ('event', 'num_classes', 'Number of classes', false, 'producer', null, 120),
  ('event', 'entry_platform', 'Entry platform', false, 'producer', null, 130),
  ('event', 'results_url', 'Results link', false, 'any member', null, 140),
  ('event', 'flyer_url', 'Flyer', false, 'producer', null, 150),
  ('event', 'gates_open', 'Gates open', false, 'producer', null, 160),
  ('event', 'start_time', 'Start time', false, 'producer', null, 170),
  ('event', 'about', 'About', false, 'producer', null, 180),
  ('producer', 'name', 'Producer name', true, 'producer', null, 10),
  ('producer', 'website', 'Website', true, 'producer', 'What is your website?', 20),
  ('producer', 'facebook', 'Facebook page', false, 'producer', null, 30),
  ('producer', 'contact_name', 'Contact name', true, 'producer', null, 40),
  ('producer', 'phone', 'Phone', true, 'producer', null, 50),
  ('producer', 'email', 'Email', true, 'producer', null, 60),
  ('producer', 'home_place', 'Home venue', false, 'producer', 'Where do you usually hold events?', 70);

-- Which source column feeds which shared field. New sites add rows here, not code.
create table records.field_sources (
  source_table text not null, source_column text not null,
  entity_kind text not null, field_key text not null, how text not null default 'as is',
  primary key (source_table, source_column, entity_kind, field_key),
  foreign key (entity_kind, field_key) references records.fields (entity_kind, field_key));

insert into records.field_sources (source_table, source_column, entity_kind, field_key, how)
select t, c, k, f, h from (values
  ('raw.events', 'venue', 'place', 'name', 'split "name, street, city, ST zip, country"'),
  ('raw.events', 'venue_address', 'place', 'street', 'split'), ('raw.events', 'arena', 'place', 'arena', 'as is'),
  ('raw.events', 'city', 'place', 'city', 'as is'), ('raw.events', 'state', 'place', 'state', 'as is'),
  ('raw.tdc_events', 'venue', 'place', 'name', 'split'), ('raw.tdc_events', 'city', 'place', 'city', 'as is'),
  ('raw.tdc_events', 'state', 'place', 'state', 'as is'),
  ('barrel_db.event_address_parts', 'venue_name', 'place', 'name', 'as is'),
  ('barrel_db.event_address_parts', 'street_address', 'place', 'street', 'as is'),
  ('barrel_db.event_address_parts', 'city', 'place', 'city', 'as is'),
  ('barrel_db.event_address_parts', 'state', 'place', 'state', 'as is'),
  ('barrel_db.event_address_parts', 'zip', 'place', 'zip', 'as is'),
  ('barrel_db.event_address_parts', 'country', 'place', 'country', 'as is'),
  ('barrel_db.event_addresses', 'venue', 'place', 'name', 'split'),
  ('barrel_db.event_addresses', 'street_address', 'place', 'street', 'as is'),
  ('barrel_db.event_details', 'venue', 'place', 'name', 'split'), ('barrel_db.event_details', 'city', 'place', 'city', 'as is'),
  ('barrel_db.event_details', 'state', 'place', 'state', 'as is'),
  ('raw.arena_saddl_events', 'venue', 'place', 'name', 'split'), ('raw.arena_saddl_events', 'venue_address', 'place', 'street', 'split'),
  ('raw.arena_saddl_events', 'arena', 'place', 'arena', 'as is'), ('raw.arena_saddl_events', 'country', 'place', 'country', 'as is'),
  ('raw.split_timing_events', 'venue', 'place', 'name', 'split'), ('raw.split_timing_events', 'country', 'place', 'country', 'as is'),
  ('raw.saddlebook_events', 'venue', 'place', 'name', 'split'),
  ('raw.barrelentrypro_events', 'venue', 'place', 'name', 'as is'),
  ('raw.barrelentrypro_events', 'street_address', 'place', 'street', 'split'),
  ('raw.au_events', 'venue', 'place', 'name', 'split'), ('raw.au_events', 'venue_address', 'place', 'street', 'split'),
  ('raw.sgp_brasil_events', 'venue', 'place', 'name', 'split'), ('raw.sgp_brasil_events', 'venue_address', 'place', 'street', 'split'),
  ('raw.bpitaly_events', 'venue', 'place', 'name', 'split'), ('raw.bpitaly_events', 'venue_address', 'place', 'street', 'split'),
  ('raw.ncha_italy_events', 'venue', 'place', 'name', 'split'),
  ('raw.events', 'name', 'event', 'name', 'as is'), ('raw.events', 'start_date', 'event', 'start_date', 'as is'),
  ('raw.events', 'end_date', 'event', 'end_date', 'as is'), ('raw.events', 'producer_name', 'event', 'producer', 'as is'),
  ('raw.events', 'association', 'event', 'association', 'as is'), ('raw.events', 'entry_fee', 'event', 'entry_fee', 'as is'),
  ('raw.events', 'added_money', 'event', 'added_money', 'as is'), ('raw.events', 'total_paid_out', 'event', 'total_paid_out', 'as is'),
  ('raw.events', 'total_entries', 'event', 'total_entries', 'as is'), ('raw.events', 'num_classes', 'event', 'num_classes', 'as is'),
  ('raw.events', 'platform', 'event', 'entry_platform', 'as is'), ('raw.events', 'results_source_url', 'event', 'results_url', 'as is'),
  ('raw.tdc_events', 'event_name', 'event', 'name', 'as is'), ('raw.tdc_events', 'start_date', 'event', 'start_date', 'as is'),
  ('raw.tdc_events', 'end_date', 'event', 'end_date', 'as is'), ('raw.tdc_events', 'producer', 'event', 'producer', 'as is'),
  ('raw.tdc_events', 'association', 'event', 'association', 'as is'), ('raw.tdc_events', 'total_entries', 'event', 'total_entries', 'as is'),
  ('raw.tdc_events', 'number_of_classes', 'event', 'num_classes', 'as is'),
  ('barrel_db.event_details', 'event_name', 'event', 'name', 'as is'), ('barrel_db.event_details', 'start_date', 'event', 'start_date', 'as is'),
  ('barrel_db.event_details', 'end_date', 'event', 'end_date', 'as is'), ('barrel_db.event_details', 'producer', 'event', 'producer', 'as is'),
  ('barrel_db.event_details', 'entry_fee', 'event', 'entry_fee', 'as is'), ('barrel_db.event_details', 'added_money', 'event', 'added_money', 'as is'),
  ('raw.arena_saddl_events', 'discipline', 'event', 'discipline', 'as is'), ('raw.au_events', 'discipline', 'event', 'discipline', 'as is'),
  ('raw.barrelentrypro_events', 'flyer_url', 'event', 'flyer_url', 'as is'),
  ('raw.barrelentrypro_events', 'gates_open', 'event', 'gates_open', 'as is'),
  ('raw.barrelentrypro_events', 'start_time', 'event', 'start_time', 'as is'),
  ('raw.barrelentrypro_events', 'about', 'event', 'about', 'as is'),
  ('raw.tdc_producers', 'producer', 'producer', 'name', 'as is'), ('raw.tdc_producers', 'website', 'producer', 'website', 'as is'),
  ('raw.tdc_producers', 'facebook', 'producer', 'facebook', 'as is'), ('raw.tdc_producers', 'contact_name', 'producer', 'contact_name', 'as is'),
  ('raw.tdc_producers', 'phone', 'producer', 'phone', 'as is'), ('raw.tdc_producers', 'email', 'producer', 'email', 'as is'),
  ('barrel_db.event_details', 'producer_website', 'producer', 'website', 'as is')
) v(t, c, k, f, h);

-- How much each source is trusted, per field or for all fields (field_key '*'). Source names are lower case.
-- Unlisted sources get 0.5.
create table records.source_trust (
  source text not null, field_key text not null default '*', trust numeric not null check (trust between 0 and 1),
  note text, updated_by text not null default 'seed', updated_at timestamptz not null default now(),
  primary key (source, field_key));

insert into records.source_trust (source, field_key, trust, note) values
  ('owner', '*', 0.90, 'claimed venue owner or producer answering for their own record'),
  ('member', '*', 0.70, 'a member answering a missing-field ask'),
  ('tdc_sheet', '*', 0.80, 'researched events sheet (TDC), full street addresses'),
  ('tdc_sheet', 'street', 0.85, null),
  ('saddlebook', '*', 0.75, 'entry platform, Google-formatted addresses'),
  ('barrelentrypro', '*', 0.75, null), ('nextgen', '*', 0.65, null), ('sgp', '*', 0.65, null),
  ('stockyard', '*', 0.65, null),
  ('google_sheets', '*', 0.60, 'older hand-made sheets'), ('ai_guess', '*', 0.20, 'never wins over a real source');

-- The per-field "which value wins" rule. Every value from every source is still kept and shown as
-- "other sources say"; this only picks the one shown first. Public-record facts are never hidden (Dec 19 rule).
create table records.pick_rules (
  entity_kind text not null, field_key text not null,
  rule text not null default 'most_trusted'
  check (rule in ('most_trusted', 'most_sources', 'most_recent', 'longest')),
  then_by text not null default 'most_sources' check (then_by in ('most_trusted', 'most_sources', 'most_recent', 'longest')),
  note text, updated_by text not null default 'seed', updated_at timestamptz not null default now(),
  primary key (entity_kind, field_key), foreign key (entity_kind, field_key) references records.fields (entity_kind, field_key));

insert into records.pick_rules (entity_kind, field_key, rule, then_by, note)
select entity_kind, field_key,
       case when field_key in ('street', 'zip') then 'longest' when field_key = 'name' then 'most_sources' else 'most_trusted' end,
       case when field_key in ('street', 'zip') then 'most_trusted' else 'most_recent' end,
       case when field_key in ('street', 'zip') then 'fullest address wins (has number and street), then trust' end
from records.fields;

update records.fields set valid_pattern = '^([0-9]{5}(-[0-9]{4})?|[A-Za-z][0-9][A-Za-z] ?[0-9][A-Za-z][0-9])$'
 where field_key = 'zip';
update records.fields set valid_pattern = '^[A-Za-z]{2}$' where entity_kind = 'place' and field_key = 'state';
update records.fields set valid_pattern = '^https?://' where field_key in ('website', 'facebook', 'results_url', 'flyer_url');

-- Every edit to settings, fields, sources, trust or rules is logged (Admin Studio writes here too).
create table records.rule_log (
  id bigint generated always as identity primary key, table_name text not null, row_key text not null,
  old_row jsonb, new_row jsonb, changed_by text, changed_at timestamptz not null default now());

create function records.log_change() returns trigger language plpgsql as $$
begin
  insert into records.rule_log (table_name, row_key, old_row, new_row, changed_by)
  values (tg_table_name, coalesce(to_jsonb(new), to_jsonb(old))::text, to_jsonb(old), to_jsonb(new),
          coalesce((to_jsonb(new) ->> 'updated_by'), current_user));
  return coalesce(new, old);
end $$;

create trigger log_settings after update or delete on records.settings for each row execute function records.log_change();
create trigger log_fields after update or delete on records.fields for each row execute function records.log_change();
create trigger log_field_sources after insert or update or delete on records.field_sources for each row execute function records.log_change();
create trigger log_source_trust after insert or update or delete on records.source_trust for each row execute function records.log_change();
create trigger log_pick_rules after update or delete on records.pick_rules for each row execute function records.log_change();
