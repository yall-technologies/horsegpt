-- Puts the old name + date venue links back from the backup made by part 4.
do $$
begin
  if to_regclass('records.bak_20261219_old_event_links') is null then
    raise exception 'backup records.bak_20261219_old_event_links is missing; nothing to put back';
  end if;
end $$;
insert into records.place_links (src_table, ref, source, place_id, method, score, linked_at)
select src_table, ref, source, place_id, method, score, linked_at from records.bak_20261219_old_event_links
on conflict (src_table, ref) do nothing;
select records.refresh_asks();
