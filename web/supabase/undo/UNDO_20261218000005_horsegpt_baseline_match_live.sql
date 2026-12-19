-- Undo for 20261218000005_horsegpt_baseline_match_live (fresh copies only; on live it changed nothing).
-- Only for a test copy: puts a fresh copy back to how parts 0-4 left it.
alter table yalls_id.identity_links no force row level security;
drop index if exists yalls_id.identity_links_yalls_id_idx;
delete from horsegpt.ai_jobs where job in ('quick','deep','vet','pedigree','vision','upload');
