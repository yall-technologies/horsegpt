-- Undo Layer 8E graph edges and sharing ledger.
drop view if exists horsegpt.graph_edges;
drop view if exists horsegpt.sharing_ledger;
drop table if exists core.graph_edges;
drop table if exists core.sharing_ledger;
drop function if exists core.edge_visible(uuid, uuid, text, text, text);
