-- The Pathway switchboard now makes the links. Each pathway can name the table and columns its links come from, so a
-- trainer, rider, co-owner, parent, entry or Coggins becomes a dated link the moment it is saved, and Admin's on/off
-- switch adds or closes those links.
-- Undo: web/supabase/undo/UNDO_20261223075600_horsegpt_pathway_links.sql

alter table core.graph_pathways
  add column source_table text check (source_table ~ '^[a-z][a-z0-9_]*$'),
  add column from_column text,
  add column to_columns text[],
  add column key_columns text[] not null default '{id}',
  add column match_row jsonb,
  add column start_column text,
  add column valid_months integer check (valid_months > 0),
  add column skip_result text;
comment on column core.graph_pathways.match_row is 'Only rows holding these values make a link';
comment on column core.graph_pathways.valid_months is 'The link ends this many months after start_column, for example a Coggins';
comment on column core.graph_pathways.skip_result is 'No link when details.result matches this pattern, for example a positive Coggins';

create index graph_edges_link_key on core.graph_edges ((metadata ->> 'link_key')) where metadata ? 'link_key';

-- end_date, ended_on or removed_at on the row ends its links; an invite nobody has accepted makes none.
-- The strictest of both ends and the row itself decides who sees a link.
create or replace function core.link_scope(p_from uuid, p_to uuid, p_row_visibility text)
returns text language sql stable security definer set search_path = '' as $$
  select case when 'private' = any (v) then 'owner_only' when 'team' = any (v) then 'team' else 'members' end
    from (select coalesce(array_agg(t.visibility), '{private}') || coalesce(p_row_visibility, 'members') as v
            from ident.things t where t.thing_uuid in (p_from, p_to)) s;
$$;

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

-- A register or link problem never blocks the member's own save: it lands in the admin's error queue instead.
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

-- When a record is made private or public, its links follow at once.
create or replace function core.rescope_links_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update core.graph_edges e set visibility_scope = core.link_scope(e.from_uuid, e.to_uuid, e.metadata ->> 'row_visibility')
   where (e.from_uuid = new.thing_uuid or e.to_uuid = new.thing_uuid) and e.metadata ? 'link_key' and e.is_active;
  return null;
end $$;
create trigger things_rescope_links after update of visibility on ident.things
  for each row when (old.visibility is distinct from new.visibility) execute function core.rescope_links_trigger();

revoke all on function core.link_scope(uuid, uuid, text) from public, anon, authenticated;
revoke all on function core.sync_links(text, jsonb, boolean) from public, anon, authenticated;
revoke all on function core.sync_node_trigger() from public, anon, authenticated;
revoke all on function core.rescope_links_trigger() from public, anon, authenticated;
