-- Undo of 20261227010100_horsegpt_insurance_policies.sql. Loses cover lines, notice hours, agent pages and papers put on a policy since; the policies stay.
drop function if exists horsegpt.cover_sales_like(uuid, integer);
drop function if exists horsegpt.horse_insured(uuid);
drop function if exists horsegpt.cover_own_horses();
drop function if exists horsegpt.cover_owns(uuid, uuid);
drop function if exists horsegpt.cover_policy_save(uuid, jsonb);
drop table if exists horsegpt.stablecover_covers;
drop function if exists horsegpt.cover_mine(uuid);
alter table horsegpt.stablecover_policies drop column if exists show_insured, drop column if exists paper_upload_id, drop column if exists agent_page_id, drop column if exists notice_hours, drop column if exists kind_key;
drop index if exists horsegpt.stablecover_policies_horse_idx;
delete from core.node_sources where home_table = 'stablecover_covers';
