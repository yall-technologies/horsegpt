-- Takes the bucket away. It refuses while files are in it: empty it on the Storage page first, once the backups are kept elsewhere.
begin;
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'locked-backups') then
    raise exception 'locked-backups still holds files';
  end if;
end $$;
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.buckets where id = 'locked-backups';
commit;
