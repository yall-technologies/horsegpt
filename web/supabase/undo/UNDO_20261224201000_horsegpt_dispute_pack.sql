-- Undo 20261224201000. Removes the three functions and four columns. Dispute rows, amounts and statuses stay.
drop function if exists horsegpt.admin_dispute_pack(uuid);
drop function if exists horsegpt.admin_disputes(integer);
drop function if exists horsegpt.svc_dispute_save(jsonb, text);
alter table horsegpt.refunds drop column if exists purchase_kind, drop column if exists purchase_id,
  drop column if exists charge_ref, drop column if exists respond_by;
