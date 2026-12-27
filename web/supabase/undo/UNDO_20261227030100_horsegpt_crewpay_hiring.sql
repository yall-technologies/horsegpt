-- Undo of 20261227030100_horsegpt_crewpay_hiring.sql. Drops only what that file added.

delete from core.node_sources where home_table in ('crew_applicants', 'crew_references', 'crew_offers', 'crew_told');
drop function if exists horsegpt.crew_offer_words(o horsegpt.crew_offers);
drop table if exists horsegpt.crew_told, horsegpt.crew_offers, horsegpt.crew_references, horsegpt.crew_applicants;
drop function if exists horsegpt.crew_hire_can(p_owner uuid, p_barn uuid);
drop function if exists horsegpt.crew_words_ok(p_user uuid, p_from uuid);
drop function if exists horsegpt.crew_may_send(p_to uuid, p_keeper uuid);
drop function if exists horsegpt.crew_tell(p_user uuid, p_barn uuid, p_kind text, p_ref uuid, p_words text);
drop function if exists horsegpt.crew_row_guard();
drop function if exists horsegpt.crew_meet_calendar();
drop function if exists horsegpt.crew_stage(p_id uuid, p_stage text);
drop function if exists horsegpt.crew_from_job(p_job uuid, p_barn uuid);
drop function if exists horsegpt.crew_offer_mark(p_id uuid, p_to text);
drop function if exists horsegpt.crew_offer_answer(p_id uuid, p_yes boolean, p_note text);
drop function if exists horsegpt.crew_hire(p_id uuid);
delete from horsegpt.calendar_events where source_table = 'crew_applicants';
