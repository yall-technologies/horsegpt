-- Undo of 20261227030200_horsegpt_crewpay_people.sql. Drops only what that file added.

delete from core.node_sources where home_table in ('crew_setup', 'crew_terms', 'crew_paper_marks', 'crew_housing', 'crew_stays', 'crew_agreements', 'crew_credits');
drop function if exists horsegpt.crew_agreement_shown(g horsegpt.crew_agreements, p_user uuid);
drop function if exists horsegpt.crew_agreement_words(g horsegpt.crew_agreements);
drop table if exists horsegpt.crew_credits, horsegpt.crew_agreements, horsegpt.crew_stays, horsegpt.crew_housing, horsegpt.crew_paper_marks, horsegpt.crew_terms, horsegpt.crew_setup;
drop function if exists horsegpt.crew_young(p_crew uuid);
drop function if exists horsegpt.crew_young_list(p_barn uuid);
drop function if exists horsegpt.crew_agreement_mark(p_id uuid, p_to text, p_name text, p_on date);
drop function if exists horsegpt.crew_agreement_yes(p_id uuid, p_name text);
