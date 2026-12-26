-- yalls-backend: one private bucket for locked backups and half-done results pulls. No policy is made for it, so no
-- visitor or member can list, read or write it; only the function cloud-store reaches it. 50 MB a file: files are saved in parts.
begin;
insert into storage.buckets (id, name, public, file_size_limit)
values ('locked-backups', 'locked-backups', false, 52428800);
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
             and coalesce(qual, '') || coalesce(with_check, '') not like '%bucket_id%') then
    raise exception 'a storage rule names no bucket, so it would open this one too';
  end if;
end $$;
commit;
