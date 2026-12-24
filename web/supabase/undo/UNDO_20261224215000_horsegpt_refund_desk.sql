-- Undo for 20261224215000_horsegpt_refund_desk.sql. Refunded gifts go back to 'paid', the only word the older code knows.
drop function horsegpt.svc_refund_answer(uuid, text, text);
drop function horsegpt.svc_gift_refunded(text);
drop function horsegpt.admin_refund_again(uuid, text);
drop function horsegpt.admin_start_refund(text, uuid, integer, text);
drop function horsegpt.admin_member_payments(uuid);
drop function horsegpt.member_payments(uuid);
update horsegpt.fundraiser_donations set status = 'paid' where status = 'refunded';
alter table horsegpt.fundraiser_donations drop constraint fundraiser_donations_status_check;
alter table horsegpt.fundraiser_donations add constraint fundraiser_donations_status_check check (status = any (array['pending'::text, 'paid'::text, 'failed'::text]));
drop index horsegpt.refunds_paid_idx;
alter table horsegpt.refunds drop column paid_kind, drop column paid_id;
