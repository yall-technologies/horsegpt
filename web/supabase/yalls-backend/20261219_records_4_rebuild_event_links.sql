-- Rebuild venue links under the 95% rule (Kinnon's yes, Dec 19 18:38 UTC).
-- Old 'same event in X' links (name + date only) are backed up, removed, and rebuilt:
-- same event page stays a link (score 1.0); name + date becomes a suggestion in records.asks.
-- Backup: this file makes records.bak_20261219_old_event_links itself before it removes anything
-- (live: 443 rows, already made when this ran on Dec 19; a re-run keeps that copy).
-- Undo: UNDO_20261219_records_4_rebuild_event_links.sql
create table if not exists records.bak_20261219_old_event_links as
  select * from records.place_links where method like 'same event in %';
do $$
begin
  if exists (select 1 from records.place_links l where l.method like 'same event in %'
             and not exists (select 1 from records.bak_20261219_old_event_links b
                             where b.src_table = l.src_table and b.ref = l.ref)) then
    raise exception 'a link to be removed is not in the backup; stopping';
  end if;
end $$;
delete from records.place_links where method like 'same event in %';
select records.refresh_places();
select records.refresh_asks();
