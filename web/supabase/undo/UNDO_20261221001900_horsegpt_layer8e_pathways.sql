-- Undo Layer 8E pathways, redirects, DLQ.
drop view if exists horsegpt.graph_pathways;
drop view if exists horsegpt.uuid_redirects;
drop view if exists horsegpt.event_dlq;
drop function if exists horsegpt.graph_resolve_uuid(uuid);
drop function if exists horsegpt.graph_merge_uuid(uuid, uuid, text);
drop function if exists horsegpt.graph_undo_redirect(uuid, text);
drop function if exists horsegpt.graph_toggle_pathway(text, boolean, text);
drop function if exists horsegpt.graph_replay_dlq(uuid, text);
drop table if exists core.event_dlq;
drop function if exists core.event_dlq_seq();
drop table if exists core.uuid_redirects;
drop table if exists core.graph_pathways;
