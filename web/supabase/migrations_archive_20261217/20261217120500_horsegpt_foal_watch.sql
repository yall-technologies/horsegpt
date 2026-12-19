-- Foal watch: one new care record kind for the signs a member logs as a mare gets close to foaling
-- (udder, waxing, milk, relaxation, restlessness, milk calcium or hardness strip, milk pH, temperature).
-- The kind check in horsegpt.care_record_add is the care_record_kinds table, so this row is all it takes.
-- Night-check settings (check every N hours, camera link) ride in the details of the same kind of record.
-- Safe to run twice.
insert into horsegpt.care_record_kinds (kind, area_code, name)
values ('foal_watch_sign', 'breeding', 'Foal watch sign')
on conflict do nothing;
