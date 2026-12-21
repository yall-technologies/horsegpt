drop function if exists horsegpt.lane1_resolve_profile(uuid);
drop function if exists horsegpt.lane1_claim_bridge(uuid, uuid, text, text, text);
drop function if exists horsegpt.lane1_claim_bridge(uuid, uuid, text, text);
drop function if exists horsegpt.lane1_emit(text, text, jsonb);
drop function if exists horsegpt.lane1_outbox_seq();
drop table if exists horsegpt.lane1_outbox;
