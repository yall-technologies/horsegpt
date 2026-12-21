drop function if exists horsegpt.lane1_broadcast_open(uuid);
drop function if exists horsegpt.lane1_claim_bridge(uuid, uuid, text, text, text);
drop function if exists horsegpt.lane1_claim_horse(uuid, text, text);
drop function if exists horsegpt.lane1_token_matches(text, uuid);
drop function if exists horsegpt.lane1_horse_score(uuid);
grant execute on function horsegpt.lane1_emit(text, text, jsonb) to authenticated;
alter table horsegpt.corral_posts drop column if exists visibility;
