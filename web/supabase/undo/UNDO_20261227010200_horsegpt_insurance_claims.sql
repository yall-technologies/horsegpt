-- Undo of 20261227010200_horsegpt_insurance_claims.sql. Loses claim clocks, packets and links made since; the claims stay.
drop trigger if exists horsegpt_insurance_handover on auth.users;
drop function if exists horsegpt.cover_barn_handover();
drop trigger if exists care_records_insurance on horsegpt.care_records;
delete from horsegpt.calendar_events where source_table = 'stablecover_clocks';
drop function if exists horsegpt.cover_by_link(text, text), horsegpt.cover_link_stop(uuid), horsegpt.cover_link_make(uuid), horsegpt.cover_packet_set(uuid, jsonb, text), horsegpt.cover_agent_tell(uuid), horsegpt.cover_clock_close(uuid), horsegpt.cover_clock_told(uuid, text), horsegpt.cover_clock_start(uuid, text, timestamptz), horsegpt.cover_from_care(), horsegpt.cover_clock_put(uuid, text, timestamptz, uuid);
drop table if exists horsegpt.stablecover_packet_links, horsegpt.stablecover_packet_items, horsegpt.stablecover_clocks;
drop function if exists horsegpt.cover_clock_calendar(), horsegpt.cover_item_mine(uuid, text, uuid, uuid), horsegpt.cover_care_sendable(uuid, uuid, uuid), horsegpt.cover_care_open(uuid, uuid, uuid), horsegpt.cover_claim_mine(uuid);
alter table horsegpt.money_claims drop column if exists packet_note, drop column if exists claim_no;
delete from core.node_sources where home_table in ('stablecover_clocks', 'stablecover_packet_items', 'stablecover_packet_links');
