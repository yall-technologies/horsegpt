-- Rebuild venue links under the 95% rule (Kinnon's yes, Dec 19 18:38 UTC).
-- Old 'same event in X' links (name + date only) are backed up, removed, and rebuilt:
-- same event page stays a link (score 1.0); name + date becomes a suggestion in records.asks.
-- Backup: records.bak_20261219_old_event_links (443 rows, made before this file runs).
-- Undo: UNDO_20261219_records_4_rebuild_event_links.sql
do $$
begin
  if (select count(*) from records.bak_20261219_old_event_links) <> 443 then
    raise exception 'backup table missing or wrong size';
  end if;
end $$;
delete from records.place_links where method like 'same event in %';
select records.refresh_places();
select records.refresh_asks();
