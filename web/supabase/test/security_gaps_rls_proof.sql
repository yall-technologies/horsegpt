-- Proof, all rolled back. Member = hgtest-producer (aad6f56a...). Other people = admin@ + hgtest-vetfarrier.
\set ON_ERROR_STOP 0
begin;
-- test rows for two OTHER people + the member (rolled back at the end)
insert into horsegpt.inviter_rollups (user_id, invited_by, member_no) values
 ('b9969a7f-ebbd-4497-98b2-97c1a0acb3f1', null, 900001),
 ('dc4a029b-7589-4235-bb76-77b8dd4f5353', 'b9969a7f-ebbd-4497-98b2-97c1a0acb3f1', 900002),
 ('aad6f56a-dd9f-4d93-b958-40f6407a1fea', 'dc4a029b-7589-4235-bb76-77b8dd4f5353', 900003);
select 'server sees test rows' t, count(*) from horsegpt.inviter_rollups where member_no >= 900001;
select 'paying_upline still works (server fn), upline rows' t, count(*) from horsegpt.paying_upline('aad6f56a-dd9f-4d93-b958-40f6407a1fea'::uuid, 3);
-- become the signed-in member
select set_config('request.jwt.claims','{"sub":"aad6f56a-dd9f-4d93-b958-40f6407a1fea","role":"authenticated"}', true);
set local role authenticated;
savepoint a; select 'TEST1 member reads inviter_rollups' t, count(*) from horsegpt.inviter_rollups; rollback to savepoint a;
savepoint b; select 'TEST2 member reads identity_links' t, count(*) from yalls_id.identity_links; rollback to savepoint b;
reset role;
-- even if someone later grants SELECT by mistake, forced row security with no policy shows 0 rows
grant usage on schema horsegpt to authenticated;
grant select on horsegpt.inviter_rollups to authenticated;
grant usage on schema yalls_id to authenticated;
grant select on yalls_id.identity_links to authenticated;
set local role authenticated;
select 'TEST3 with a mistaken grant: rollup rows member sees' t, count(*) from horsegpt.inviter_rollups;
select 'TEST4 with a mistaken grant: link rows member sees' t, count(*) from yalls_id.identity_links;
reset role;
set local role anon;
savepoint c; select 'TEST5 signed-out reads inviter_rollups' t, count(*) from horsegpt.inviter_rollups; rollback to savepoint c;
reset role;
rollback;
select 'after rollback test rows left' t, count(*) from horsegpt.inviter_rollups where member_no >= 900001;
select 'grants left for authenticated' t, has_table_privilege('authenticated','horsegpt.inviter_rollups','SELECT') rollups, has_table_privilege('authenticated','yalls_id.identity_links','SELECT') links;
