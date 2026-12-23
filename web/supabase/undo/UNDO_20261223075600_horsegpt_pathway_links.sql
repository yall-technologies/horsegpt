-- Undo for 20261223075600_horsegpt_pathway_links.sql: removes the link engine and the pathway columns.
drop trigger if exists things_rescope_links on ident.things;
drop function if exists core.rescope_links_trigger();
drop function if exists core.sync_node_trigger();
drop function if exists core.sync_links(text, jsonb, boolean);
drop function if exists core.link_scope(uuid, uuid, text);
drop index if exists core.graph_edges_link_key;
alter table core.graph_pathways
  drop column if exists source_table, drop column if exists from_column, drop column if exists to_columns, drop column if exists key_columns,
  drop column if exists match_row, drop column if exists start_column, drop column if exists valid_months, drop column if exists skip_result;
