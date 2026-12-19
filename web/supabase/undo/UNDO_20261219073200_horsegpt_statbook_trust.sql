-- Undo for migrations/20261219073200_horsegpt_statbook_trust.sql (StatBook trust in the numbers). Removes only what that
-- file added: the review, link, record-claim, consent, alert, fee and correction tables and their functions, and the
-- correction-window list rows. A rider's opt-in already written to results.rider_opt_in stays (it is the rider's own
-- consent); admin decisions stay in audit_log.

drop function if exists horsegpt.admin_set_correction(uuid, text, text);
drop function if exists horsegpt.request_correction(text, text, text, text, text, date, uuid);
drop table if exists horsegpt.result_corrections;
delete from horsegpt.results_lists where list_key = 'correction_windows';
drop table if exists horsegpt.entry_fees;
drop table if exists horsegpt.result_alerts_sent;
drop function if exists horsegpt.give_result_consent(uuid);
drop table if exists horsegpt.result_consents;
drop function if exists horsegpt.admin_decide_record_claim(uuid, text, text);
drop function if exists horsegpt.claim_rider_record(text, text, text, text, uuid);
drop table if exists horsegpt.rider_record_claims;
drop function if exists horsegpt.unlink_result_horse(uuid);
drop function if exists horsegpt.link_result_to_horse(text, text, uuid, text);
drop table if exists horsegpt.result_horse_links;
drop function if exists horsegpt.admin_decide_run(uuid, text, text);
drop function if exists horsegpt.appeal_run(uuid, text);
drop function if exists horsegpt.unreview_run(uuid);
drop function if exists horsegpt.review_run(uuid, text, text, uuid, uuid);
drop function if exists horsegpt.run_review_apply(uuid);
drop function if exists horsegpt.run_review_state(uuid);
drop table if exists horsegpt.result_reviews;
drop function if exists horsegpt.results_setting_int(text);
