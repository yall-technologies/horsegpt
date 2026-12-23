-- Undo for 20261223075500_horsegpt_node_sources.sql: removes the node list and puts the earlier link helper back.
drop function if exists core.register_node(text, jsonb);
drop table if exists core.node_sources;

create or replace function core.set_single_edge(
  p_from uuid, p_from_type text, p_relation text, p_to uuid, p_to_type text, p_scope text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  update core.graph_edges set valid_to = now(), is_active = false
   where from_uuid = p_from and relation_type = p_relation and is_active and valid_to is null
     and to_uuid is distinct from p_to;
  if p_to is null then return; end if;
  update core.graph_edges set visibility_scope = p_scope
   where from_uuid = p_from and relation_type = p_relation and to_uuid = p_to and is_active and valid_to is null;
  if found then return; end if;
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  values (p_from, p_from_type, p_relation, p_to, p_to_type, 'given', p_scope)
  on conflict (from_uuid, relation_type, to_uuid, valid_from)
    do update set is_active = true, valid_to = null, visibility_scope = excluded.visibility_scope;
end $$;
