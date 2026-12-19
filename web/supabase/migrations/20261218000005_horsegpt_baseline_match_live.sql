-- Starting file, part 5: three small corrections so a fresh copy matches live exactly.
-- Found Dec 19 by comparing a fresh copy built from parts 0-4 against live, object by object
-- (tables, columns, functions, access rules, triggers, indexes, constraints, grants, jobs, buckets).
-- On live these are already true, so this part changes nothing there; it only fixes fresh copies.
--
-- 1. yalls_id.identity_links: live forces row security, has the yalls_id lookup index, and gives
--    members no direct access (from 20261217263000_yalls_id_identity_links, archived).
alter table yalls_id.identity_links force row level security;
create index if not exists identity_links_yalls_id_idx on yalls_id.identity_links (yalls_id);
revoke all on yalls_id.identity_links from public, anon, authenticated;
--
-- 2. Mail functions (another system's, kept as they are on live): live lets only the server run
--    them (20261212032359_sy034_mailbox_functions_server_only). A fresh copy's default grants in
--    the public schema would let signed-out visitors run them, so take that back here.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('mail_ack','mail_beat','mail_poll','mail_send')
  loop
    execute format('revoke execute on function %s from anon, authenticated', f);
  end loop;
end $$;
