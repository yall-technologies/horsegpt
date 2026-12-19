-- Undo for 20261219_rulebook_1..5. Removes only what the rulebook added; no other table loses rows.
delete from pipeline.alerts where source_slug = 'rulebook_watch';
delete from pipeline.load_runs where source_slug = 'rulebook_watch';
delete from pipeline.sources where slug = 'rulebook_watch';
delete from ident.things where home_table in ('rulebook.orgs', 'rulebook.programs');
delete from ident.home_tables where home_table in ('rulebook.orgs', 'rulebook.programs');
drop schema if exists rulebook cascade;
-- The two kind lists go back to what they were (only after the rows using the new kinds are gone above).
alter table ident.things drop constraint things_kind_check, add constraint things_kind_check check (kind in
  ('horse', 'person', 'business', 'event', 'place', 'product', 'producer', 'registry'));
alter table pipeline.alerts drop constraint alerts_kind_check, add constraint alerts_kind_check check (kind in
  ('login_expired', 'blocked', 'zero_rows', 'row_drop', 'schema_drift', 'quality_failed', 'pages_skipped',
   'pull_failed', 'load_failed', 'timeout', 'runbook_missing'));
