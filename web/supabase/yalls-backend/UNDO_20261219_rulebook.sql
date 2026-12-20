-- Undo for 20261219_rulebook_1..5. Removes only what the rulebook added; no other table loses rows.
delete from pipeline.alerts where source_slug in ('rulebook_watch', 'rulebook_changes');
delete from pipeline.load_runs where source_slug in ('rulebook_watch', 'rulebook_changes');
delete from pipeline.sources where slug in ('rulebook_watch', 'rulebook_changes');
delete from ident.things where home_table = 'rulebook.orgs';
drop schema if exists rulebook cascade;
-- association_books, refresh_association_rules and the extra watch pages live in schema rulebook and go with it.
