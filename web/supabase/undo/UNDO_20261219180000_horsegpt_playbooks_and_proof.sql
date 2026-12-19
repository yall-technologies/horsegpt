-- Undo for migrations/20261219180000_horsegpt_playbooks_and_proof.sql. Removes only what that file added:
-- the proof and playbook tables, the gaps view and the five functions. Proof rows are copied to audit_log first
-- (action proof.archive) so no evidence is lost. Nothing else changes.
begin;
insert into horsegpt.audit_log (action, target_kind, target_id, after, reason)
select 'proof.archive', 'proof_run', r.id::text, to_jsonb(r) || jsonb_build_object('steps',
  (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from horsegpt.proof_steps s where s.run_id = r.id)),
  'undo of 20261219180000'
from horsegpt.proof_runs r;
drop view if exists horsegpt.proof_gaps;
drop table if exists horsegpt.proof_steps;
drop table if exists horsegpt.proof_runs;
drop table if exists horsegpt.change_requests;
drop table if exists horsegpt.playbook_steps;
drop table if exists horsegpt.playbooks;
drop function if exists horsegpt.proof_record(jsonb);
drop function if exists horsegpt.playbook_unload(int);
drop function if exists horsegpt.playbook_load(jsonb, text, text, int);
drop function if exists horsegpt.playbook_problem(jsonb);
drop function if exists horsegpt.playbook_lock();
commit;
