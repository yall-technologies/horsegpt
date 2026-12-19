-- Puts the 443 old name + date venue links back from the backup.
insert into records.place_links
select * from records.bak_20261219_old_event_links
on conflict (src_table, ref) do nothing;
select records.refresh_asks();
