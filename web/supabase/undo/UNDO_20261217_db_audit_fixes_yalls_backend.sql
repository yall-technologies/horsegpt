-- Undo for registry/20261217_db_audit_fixes_yalls_backend.sql (yalls-backend). Run as postgres in one transaction.
-- Functions A+B: re-run MacBook ~/equine_load/db_audit_p2/fns_before.sql (exact live text before 07:58:30Z Dec 16),
--   or pg_restore the 5 function definitions from ~/equine_load/backups/yalls_backend_schema_20261216T0747Z_pre_db_audit_p2.dump.
grant execute on function horsegpt_read.ok(text) to public, anon, authenticated;
grant execute on function horsegpt_read.km(double precision,double precision,double precision,double precision) to public, anon, authenticated;
alter view barrel_db.results_money reset (security_invoker);
alter view barrel_db.results_dedup reset (security_invoker);
alter table horsegpt_read.businesses no force row level security;
alter table horsegpt_read.access no force row level security;
alter table horsegpt_read.listing_merge no force row level security;
alter table horsegpt_read.businesses_bak_20261216e disable row level security;
alter table horsegpt_read.businesses_bak_20261216g disable row level security;
alter table raw.businesses disable row level security;
alter table raw.business_people disable row level security;
alter function equine_db.try_num(text) reset search_path;
alter function equine_db.try_int(text) reset search_path;
alter function equine_db.try_date(text) reset search_path;
alter function equine_db.try_money(text) reset search_path;
alter function equine_db.try_jsonb(text) reset search_path;
alter function equine_db.norm(text) reset search_path;
alter function equine_db.block_audit_change() reset search_path;
-- indexes (outside a transaction):
-- drop index concurrently if exists equine_db.event_classes_event_id_idx;
-- drop index concurrently if exists equine_db.results_event_class_id_idx;
