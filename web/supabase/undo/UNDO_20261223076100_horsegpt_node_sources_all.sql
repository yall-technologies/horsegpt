-- Puts the earlier functions back and removes the added sources with their nodes and links.
drop function if exists horsegpt.admin_find_nodes(text, integer);
drop function if exists horsegpt.admin_node_links(uuid, integer);
delete from core.graph_edges e using ident.things t, core.node_sources n
 where t.thing_uuid in (e.from_uuid, e.to_uuid) and n.private_links and t.home_table = 'horsegpt.' || n.home_table;
delete from ident.things t using core.node_sources n where n.private_links and t.home_table = 'horsegpt.' || n.home_table;
delete from core.graph_edges e using ident.things t where t.thing_uuid in (e.from_uuid, e.to_uuid) and t.home_table = 'horsegpt.animal_ties';
delete from ident.things where home_table = 'horsegpt.animal_ties';
create or replace function core.register_node(p_table text, p_row jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s core.node_sources; v_uuid uuid; v_owner uuid; v_visibility text;
begin
  select * into s from core.node_sources n where n.home_table = p_table and n.enabled;
  if not found then return null; end if;
  v_uuid := (p_row ->> s.id_column)::uuid;
  v_owner := (p_row ->> s.owner_column)::uuid;
  v_visibility := case
    when p_row ->> 'hidden_at' is not null then 'private'
    when s.open_match is not null then case when p_row @> s.open_match then 'members' else s.default_visibility end
    when s.visibility_column is not null then
      case when p_row ->> s.visibility_column in ('public', 'members', 'team') then p_row ->> s.visibility_column else 'private' end
    else s.default_visibility end;
  insert into ident.things as t
    (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id, is_minor, label, visibility)
  values (v_uuid, s.entity_type, coalesce(p_row ->> s.kind_column, s.kind), 'horsegpt.' || p_table, v_uuid::text,
          case when v_owner is null then 'unclaimed' else 'claimed' end, v_owner,
          v_owner is not null and coalesce(horsegpt.is_minor_account(v_owner), false), p_row ->> s.label_column, v_visibility)
  on conflict (thing_uuid) do update set
    entity_type = excluded.entity_type, kind = excluded.kind, home_table = excluded.home_table, claim_status = excluded.claim_status,
    owner_user_id = excluded.owner_user_id, is_minor = excluded.is_minor, label = excluded.label, visibility = excluded.visibility;
  perform core.set_single_edge(v_uuid, s.entity_type, s.owner_relation, v_owner, 'person',
    case v_visibility when 'private' then 'owner_only' when 'team' then 'team' else 'members' end);
  return v_uuid;
end $$;

create or replace function core.sync_links(p_table text, p_row jsonb, p_deleted boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p core.graph_pathways; v_key text; v_from uuid; v_to uuid; v_targets uuid[]; v_start timestamptz; v_end timestamptz;
  v_ends date; v_visibility text := p_row ->> 'visibility'; v_scope text; v_from_type text; v_to_type text;
begin
  v_ends := coalesce(p_row ->> 'end_date', p_row ->> 'ended_on', p_row ->> 'removed_at')::date;
  for p in select * from core.graph_pathways g where g.source_table = p_table order by g.pathway_key loop
    select p.pathway_key || ':' || string_agg(coalesce(p_row ->> k, ''), ':' order by n) into v_key
      from unnest(p.key_columns) with ordinality as c(k, n);
    v_from := (p_row ->> p.from_column)::uuid;
    v_start := (p_row ->> p.start_column)::timestamptz;
    v_end := case when p.valid_months is null then v_ends::timestamptz
                  else coalesce((p_row ->> 'expires_on')::timestamptz, v_start + make_interval(months => p.valid_months)) end;
    v_targets := '{}';
    if not p_deleted and p.enabled and (p.match_row is null or p_row @> p.match_row) and (v_end is null or v_end > now())
       and not (p_row ? 'accepted_at' and p_row ->> 'accepted_at' is null)
       and (p.skip_result is null or coalesce(p_row #>> '{details,result}', '') !~* p.skip_result) then
      select t.entity_type into v_from_type from ident.things t where t.thing_uuid = v_from;
      if found then
        select coalesce(array_agg(distinct t.thing_uuid), '{}') into v_targets
          from unnest(p.to_columns) c
          cross join lateral jsonb_array_elements_text(
            case jsonb_typeof(p_row -> c) when 'array' then p_row -> c when 'string' then jsonb_build_array(p_row -> c) else '[]'::jsonb end) x
          join ident.things t on t.thing_uuid = x::uuid
         where t.thing_uuid <> v_from;
      end if;
    end if;
    update core.graph_edges e set is_active = false, valid_to = now()
     where e.metadata ->> 'link_key' = v_key and e.is_active and (e.from_uuid is distinct from v_from or e.to_uuid <> all (v_targets));
    foreach v_to in array v_targets loop
      v_scope := core.link_scope(v_from, v_to, v_visibility);
      update core.graph_edges e set visibility_scope = v_scope, valid_to = v_end
       where e.metadata ->> 'link_key' = v_key and e.to_uuid = v_to and e.is_active;
      continue when found;
      -- Someone already linked these two the same way: keep that link, don't show it twice.
      continue when exists (select 1 from core.graph_edges e where e.from_uuid = v_from and e.relation_type = p.relation_type
                               and e.to_uuid = v_to and e.is_active and (e.valid_to is null or e.valid_to > now()));
      select t.entity_type into v_to_type from ident.things t where t.thing_uuid = v_to;
      insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, valid_from, valid_to, provenance_kind, visibility_scope, metadata)
      values (v_from, v_from_type, p.relation_type, v_to, v_to_type, coalesce(v_start, now()), v_end, 'linked', v_scope,
              jsonb_strip_nulls(jsonb_build_object('link_key', v_key, 'row_visibility', v_visibility, 'share_pct', p_row -> 'share_pct')))
      on conflict (from_uuid, relation_type, to_uuid, valid_from) do update
        set is_active = true, valid_to = excluded.valid_to, visibility_scope = excluded.visibility_scope, metadata = excluded.metadata;
    end loop;
  end loop;
end $$;

create or replace function core.sync_node_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end; v_uuid uuid;
begin
  if tg_op = 'DELETE' then
    perform core.sync_links(tg_table_name, v_row, true);
    select t.thing_uuid into v_uuid from ident.things t
     where t.home_table = 'horsegpt.' || tg_table_name and t.home_key = v_row ->> 'id';
    if v_uuid is not null then
      delete from core.field_values where entity_uuid = v_uuid;
      delete from ident.source_ids where thing_uuid = v_uuid;
      delete from core.graph_edges where from_uuid = v_uuid or to_uuid = v_uuid;
      delete from ident.things where thing_uuid = v_uuid;
    end if;
  else
    perform core.register_node(tg_table_name, v_row);
    perform core.sync_links(tg_table_name, v_row, false);
  end if;
  return null;
exception when others then
  insert into core.event_dlq (dedupe_key, payload, error)
  values ('node-' || tg_table_name || '-' || md5(v_row::text) || '-' || txid_current(),
          jsonb_build_object('table', tg_table_name, 'id', v_row ->> 'id', 'op', tg_op), sqlerrm)
  on conflict (dedupe_key) do nothing;
  return null;
end $$;

create or replace function horsegpt.graph_inverse_relation(p_relation text)
returns text language sql immutable set search_path = '' as $$
  select case p_relation
    when 'owned_by' then 'owns' when 'sired_by' then 'sire_of' when 'dam_of' then 'out_of'
    when 'boarded_at' then 'boards' when 'trained_by' then 'trains' when 'ridden_by' then 'rides'
    when 'leased_by' then 'leases' when 'bred_by' then 'breeder_of' when 'treated_by' then 'treats'
    when 'cared_by' then 'cares_for' when 'managed_by' then 'manages' when 'stands_at' then 'stands'
    when 'represented_by' then 'represents' when 'produced_by' then 'produces' when 'competed_at' then 'competitor_at'
    when 'entered_in' then 'has_entry' when 'entered_by' then 'entered' when 'ran_as' then 'has_run'
    when 'result_of' then 'has_result' when 'certifies' then 'certified_by' when 'about' then 'has_record'
    when 'documents' then 'documented_by' when 'lists' then 'listed_in' when 'posted_by' then 'posted'
    when 'sold_by' then 'sells' when 'hauled' then 'hauled_on' when 'going_to' then 'visited_by'
    when 'bred' then 'bred_in' when 'produced_foal' then 'foaled_from' when 'due_for' then 'has_task'
    when 'part_of' then 'includes' when 'kept_at' then 'keeps' when 'holds_role' then 'staffed_by'
    when 'same_as' then 'same_as' when 'billed_to' then 'billed_on' when 'tagged_in' then 'tags'
    when 'sponsored_by' then 'sponsors' when 'follows' then 'followed_by'
    else 'inverse_' || coalesce(p_relation, 'link')
  end;
$$;
CREATE OR REPLACE FUNCTION core.edge_visible(p_from uuid, p_to uuid, p_scope text, p_from_type text, p_to_type text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_minor boolean := false;
  v_owner uuid;
begin
  if horsegpt.is_admin() then return true; end if;
  select coalesce(bool_or(t.is_minor), false) into v_minor
    from ident.things t where t.thing_uuid in (p_from, p_to);
  if v_minor and p_scope in ('public', 'members') then
    select t.owner_user_id into v_owner from ident.things t
     where t.thing_uuid in (p_from, p_to) and t.is_minor limit 1;
    if v_uid is null or v_owner is distinct from v_uid then return false; end if;
  end if;
  if p_scope = 'lockbox_server_only' then
    return exists (
      select 1 from horsegpt.vetvault_access_grants g
       where g.status = 'active'
         and (g.owner_id = v_uid or g.grantee_id = v_uid)
         and (g.animal_id = p_from or g.animal_id = p_to)
    );
  end if;
  if p_scope = 'public' then return true; end if;
  if v_uid is null then return false; end if;
  if p_scope = 'members' then return true; end if;
  if p_scope = 'owner_only' then
    return exists (
      select 1 from ident.things t
       where t.thing_uuid in (p_from, p_to) and t.owner_user_id = v_uid
    );
  end if;
  if p_scope = 'team' then
    return exists (
      select 1 from core.sharing_ledger s
       where s.status = 'active'
         and s.subject_uuid in (p_from, p_to)
         and (s.grantor_uuid = v_uid or s.grantee_uuid = v_uid)
    ) or exists (
      select 1 from ident.things t
       where t.thing_uuid in (p_from, p_to) and t.owner_user_id = v_uid
    );
  end if;
  return false;
end $function$;
drop function if exists core.typed_name_node(jsonb);
drop function if exists core.links_are_private(uuid);
delete from core.node_sources where private_links;
alter table core.node_sources drop column key_columns, drop column private_links, drop column on_demand;
alter table core.graph_pathways drop column to_table;
