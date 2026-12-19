-- Undo for 20261219_records_1 to _6: removes only what they added (the whole records schema, its backup
-- table included). Nothing outside records was changed by them, except that ident (PR 31) builds on records:
-- undo ident first (UNDO_20261219_ident.sql), or this stops without removing anything.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'ident') then
    raise exception 'schema ident still uses records; run UNDO_20261219_ident.sql first';
  end if;
  drop schema if exists records cascade;
end $$;
