-- APPLIED to yalls-backend (wrzrymnfrtfskgvzbkwh) 2026-12-16 07:58:30Z from MacBook psql (~/equine_load/db_audit_p2/run.sh apply), one transaction after a rolled-back dry run.
-- Blocks A+B applied by re-creating the live function bodies with the two edits (A only matched horsegpt_event_results + horsegpt_results_for; results_find and event_get have no such filter). C-F applied as written. H indexes run after (concurrently). E drops and G/I reviews NOT run.
-- Backup: MacBook ~/equine_load/backups/yalls_backend_schema_20261216T0747Z_pre_db_audit_p2.dump ; live function text before: ~/equine_load/db_audit_p2/fns_before.sql ; undo: web/supabase/undo/UNDO_20261217_db_audit_fixes_yalls_backend.sql

-- A. Plain: stop showing season/lifetime standings rows as race results (they carry about $1.5B of totals).
--    Edit the equine branch of horsegpt_results_for, horsegpt_event_results, horsegpt_results_find, horsegpt_event_get:
--    add   and coalesce(r.row_type,'') not in ('standings','aggregate')   next to  r.status::text <> 'rejected'.
--    (Needs the function bodies re-created; use create or replace with the same text plus that line.)

-- B. Plain: read barrel results from the de-duplicated view so duplicated WPRA money (about $48.3M) never shows.
--    In horsegpt_results_for, horsegpt_event_results, horsegpt_sire_progeny replace "from barrel_db.results r"
--    with "from barrel_db.results_money r" (same columns).

-- C. Plain: only the server (service role) should call the directory/results functions; anon and members should not.
-- (blanket form, NOT recommended: revoke execute on all functions in schema public from anon, authenticated;)
-- safer, per function (repeat for each name):
-- revoke execute on function public.horsegpt_business_admin_edit(text,text,text,jsonb,text) from public, anon, authenticated;
revoke execute on function horsegpt_read.ok(text) from public, anon, authenticated;
revoke execute on function horsegpt_read.km(double precision,double precision,double precision,double precision) from public, anon, authenticated;

-- D. Plain: make owner-run views obey the caller's rights, and force RLS on key tables.
alter view barrel_db.results_money set (security_invoker = true);
alter view barrel_db.results_dedup set (security_invoker = true);
alter table horsegpt_read.businesses force row level security;
alter table horsegpt_read.access force row level security;
alter table horsegpt_read.listing_merge force row level security;

-- E. Plain: lock the backup copies now, then delete them after sign-off.
alter table horsegpt_read.businesses_bak_20261216e enable row level security;
alter table horsegpt_read.businesses_bak_20261216g enable row level security;
-- after sign-off:
-- drop table horsegpt_read.businesses_bak_20261216c, horsegpt_read.businesses_bak_20261216d,
--            horsegpt_read.businesses_bak_20261216e, horsegpt_read.businesses_bak_20261216g;
alter table raw.businesses enable row level security;
alter table raw.business_people enable row level security;

-- F. Plain: pin the search path on equine_db helper functions.
alter function equine_db.try_num(text) set search_path = '';
alter function equine_db.try_int(text) set search_path = '';
alter function equine_db.try_date(text) set search_path = '';
alter function equine_db.try_money(text) set search_path = '';
alter function equine_db.try_jsonb(text) set search_path = '';
alter function equine_db.norm(text) set search_path = '';
alter function equine_db.block_audit_change() set search_path = '';

-- G. Plain: list the 92 duplicate business groups for review (read-only; names only, no contact data).
-- select horsegpt_read.norm_name(name) n, lower(city) c, state, array_agg(listing_id) ids
-- from horsegpt_read.businesses where not hidden group by 1,2,3 having count(*)>1;

-- H. Plain: add the two missing join indexes (run outside a transaction; concurrently avoids locking).
create index concurrently if not exists event_classes_event_id_idx on equine_db.event_classes (event_id);
create index concurrently if not exists results_event_class_id_idx on equine_db.results (event_class_id);

-- I. Plain: list the 5 negative-money rows for manual review (counts only; do not delete automatically).
-- select id, source_id, payout, place from equine_db.results where payout < 0;
