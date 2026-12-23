-- Undo for 20261223075000_horsegpt_graph_write_guards.sql: puts the earlier functions back.
create or replace function horsegpt.graph_upsert_temporal_edge(
  p_from uuid, p_from_type text, p_relation text, p_to uuid, p_to_type text,
  p_provenance text, p_visibility text, p_confidence numeric
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_relation in ('owned_by', 'trained_by', 'boarded_at', 'leased_by', 'ridden_by') then
    update core.graph_edges
       set valid_to = now(), is_active = false
     where from_uuid = p_from and relation_type = p_relation and is_active = true and valid_to is null;
  end if;
  insert into core.graph_edges (
    from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope, confidence_score
  ) values (
    p_from, p_from_type, p_relation, p_to, p_to_type,
    coalesce(p_provenance, 'given'), coalesce(p_visibility, 'public'), coalesce(p_confidence, 1.0)
  )
  on conflict (from_uuid, relation_type, to_uuid, valid_from) do nothing
  returning edge_uuid into v_id;
  if v_id is null then
    select e.edge_uuid into v_id from core.graph_edges e
     where e.from_uuid = p_from and e.relation_type = p_relation and e.to_uuid = p_to
     order by e.created_at desc limit 1;
  end if;
  return v_id;
end $$;

create or replace function horsegpt.graph_traverse(
  p_start uuid, p_relation text, p_cursor uuid, p_limit integer
) returns table (
  edge_uuid uuid, from_uuid uuid, to_uuid uuid, relation_type text, hop integer
) language plpgsql stable security definer set search_path = '' as $$
declare
  v_hops integer;
  v_page integer;
begin
  v_hops := horsegpt.setting_int('graph_max_hops', 6);
  v_page := coalesce(p_limit, horsegpt.setting_int('graph_page_size', 20));
  return query
  with recursive walk as (
    select e.edge_uuid, e.from_uuid, e.to_uuid, e.relation_type, 1 as hop,
           array[e.from_uuid, e.to_uuid] as path
      from core.graph_edges e
     where e.from_uuid = p_start and e.is_active
       and (p_relation is null or e.relation_type = p_relation)
    union all
    select e.edge_uuid, e.from_uuid, e.to_uuid, e.relation_type, w.hop + 1,
           w.path || e.to_uuid
      from walk w
      join core.graph_edges e on e.from_uuid = w.to_uuid and e.is_active
     where w.hop < v_hops
       and (p_relation is null or e.relation_type = p_relation)
       and not (e.to_uuid = any (w.path))
  )
  select w.edge_uuid, w.from_uuid, w.to_uuid, w.relation_type, w.hop
    from walk w
   where p_cursor is null or w.edge_uuid > p_cursor
   order by w.edge_uuid
   limit v_page;
end $$;

drop function if exists horsegpt.can_edit_entity(uuid);
drop function if exists core.can_edit_thing(uuid);
