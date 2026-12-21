-- Undo Layer 8E graph RPCs.
drop function if exists horsegpt.graph_upsert_temporal_edge(uuid, text, text, uuid, text, text, text, numeric);
drop function if exists horsegpt.graph_traverse(uuid, text, uuid, integer);
drop function if exists horsegpt.graph_revoke_share(uuid, text);
