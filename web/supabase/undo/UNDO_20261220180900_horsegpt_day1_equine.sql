-- Undo Day-1 equine claim spine.
drop function if exists horsegpt.claim_match_after_otp(text, text, text);
drop table if exists horsegpt.proactive_nudges;
drop table if exists horsegpt.proactive_triggers;
drop table if exists horsegpt.claim_match_queue;
