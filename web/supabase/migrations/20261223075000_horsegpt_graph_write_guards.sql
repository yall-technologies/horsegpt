-- Closes three gaps in the Layer 8E graph. Before this, any signed-in member could write an ownership link or a
-- field value on a record that isn't theirs, and graph_traverse returned private links to everyone.
-- Undo: web/supabase/undo/UNDO_20261223075000_horsegpt_graph_write_guards.sql

create or replace function core.can_edit_thing(p_uuid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and p_uuid is not null and (
    horsegpt.is_admin()
    or p_uuid = (select auth.uid())
    or exists (select 1 from ident.things t where t.thing_uuid = p_uuid and t.owner_user_id = (select auth.uid()))
    or exists (select 1 from horsegpt.animals a where a.id = p_uuid and a.owner_id = (select auth.uid()))
    or exists (select 1 from horsegpt.profiles p where p.id = p_uuid and p.owner_id = (select auth.uid()))
    or exists (select 1 from horsegpt.events e where e.id = p_uuid and e.owner_id = (select auth.uid()))
  );
$$;
revoke all on function core.can_edit_thing(uuid) from public, anon, authenticated;

create or replace function horsegpt.can_edit_entity(p_entity uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select core.can_edit_thing(p_entity);
$$;
revoke all on function horsegpt.can_edit_entity(uuid) from public, anon;
grant execute on function horsegpt.can_edit_entity(uuid) to authenticated;

create or replace function horsegpt.graph_upsert_temporal_edge(
  p_from uuid, p_from_type text, p_relation text, p_to uuid, p_to_type text,
  p_provenance text, p_visibility text, p_confidence numeric
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := (select auth.uid()); v_admin boolean := horsegpt.is_admin(); v_provenance text;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not core.can_edit_thing(p_from) then
    raise exception 'Only the owner or an admin can link this record' using errcode = '42501';
  end if;
  if not v_admin and p_relation = 'owned_by' and p_to is distinct from v_uid then
    raise exception 'Use an ownership transfer to change the owner' using errcode = '42501';
  end if;
  v_provenance := coalesce(p_provenance, 'given');
  if not v_admin and v_provenance = 'verified' and p_relation <> 'owned_by' then v_provenance := 'given'; end if;
  select e.edge_uuid into v_id from core.graph_edges e
   where e.from_uuid = p_from and e.relation_type = p_relation and e.to_uuid = p_to
     and e.is_active and e.valid_to is null
   order by e.created_at desc limit 1;
  if v_id is not null then
    update core.graph_edges
       set provenance_kind = v_provenance, visibility_scope = coalesce(p_visibility, visibility_scope),
           confidence_score = coalesce(p_confidence, confidence_score)
     where edge_uuid = v_id;
    return v_id;
  end if;
  if p_relation in ('owned_by', 'trained_by', 'boarded_at', 'leased_by', 'ridden_by') then
    update core.graph_edges
       set valid_to = now(), is_active = false
     where from_uuid = p_from and relation_type = p_relation and is_active and valid_to is null;
  end if;
  insert into core.graph_edges (
    from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope, confidence_score
  ) values (
    p_from, p_from_type, p_relation, p_to, p_to_type, v_provenance, coalesce(p_visibility, 'public'), coalesce(p_confidence, 1.0)
  )
  on conflict (from_uuid, relation_type, to_uuid, valid_from) do update set is_active = true, valid_to = null
  returning edge_uuid into v_id;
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
       and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
       and (p_relation is null or e.relation_type = p_relation)
    union all
    select e.edge_uuid, e.from_uuid, e.to_uuid, e.relation_type, w.hop + 1,
           w.path || e.to_uuid
      from walk w
      join core.graph_edges e on e.from_uuid = w.to_uuid and e.is_active
     where w.hop < v_hops
       and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
       and (p_relation is null or e.relation_type = p_relation)
       and not (e.to_uuid = any (w.path))
  )
  select w.edge_uuid, w.from_uuid, w.to_uuid, w.relation_type, w.hop
    from walk w
   where p_cursor is null or w.edge_uuid > p_cursor
   order by w.edge_uuid
   limit v_page;
end $$;
