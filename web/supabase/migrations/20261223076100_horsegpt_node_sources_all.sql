-- Every table becomes a node source: what each row is, whose it is, and who may see it. A row belongs to a member only
-- where that table's own row rule lets the member read it. Everything added here is private: the member and admins.
-- Undo: web/supabase/undo/UNDO_20261223076100_horsegpt_node_sources_all.sql

alter table core.node_sources
  add column key_columns text[] not null default '{id}',
  add column private_links boolean not null default false,
  add column on_demand boolean not null default false;
comment on column core.node_sources.key_columns is 'The columns that name a row, for tables other records point to by a word instead of a UUID';
comment on column core.node_sources.private_links is 'Links from these rows are for the row''s own member and admins, never for the person at the other end';
comment on column core.node_sources.on_demand is 'Giant lists and busy logs: a row becomes a node when first linked or looked up';
alter table core.graph_pathways add column to_table text check (to_table ~ '^[a-z][a-z0-9_]*$');
comment on column core.graph_pathways.to_table is 'Set when the link is found by that table''s key instead of a UUID';

create or replace function core.register_node(p_table text, p_row jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s core.node_sources; v_uuid uuid; v_owner uuid; v_visibility text; v_key text;
begin
  select * into s from core.node_sources n where n.home_table = p_table and n.enabled;
  if not found then return null; end if;
  v_uuid := (p_row ->> s.id_column)::uuid;
  if v_uuid is null then return null; end if;
  select string_agg(coalesce(p_row ->> k, ''), ':' order by n) into v_key from unnest(s.key_columns) with ordinality as c(k, n);
  v_owner := (p_row ->> s.owner_column)::uuid;
  v_visibility := case
    when p_row ->> 'hidden_at' is not null then 'private'
    when s.open_match is not null then case when p_row @> s.open_match then 'members' else s.default_visibility end
    when s.visibility_column is not null then
      case when p_row ->> s.visibility_column in ('public', 'members', 'team') then p_row ->> s.visibility_column else 'private' end
    else s.default_visibility end;
  insert into ident.things as t
    (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id, is_minor, label, visibility)
  values (v_uuid, s.entity_type, coalesce(p_row ->> s.kind_column, s.kind), 'horsegpt.' || p_table, v_key,
          case when v_owner is null then 'unclaimed' else 'claimed' end, v_owner,
          v_owner is not null and coalesce(horsegpt.is_minor_account(v_owner), false), p_row ->> s.label_column, v_visibility)
  on conflict (thing_uuid) do update set
    entity_type = excluded.entity_type, kind = excluded.kind, home_table = excluded.home_table, home_key = excluded.home_key,
    claim_status = excluded.claim_status, owner_user_id = excluded.owner_user_id, is_minor = excluded.is_minor,
    label = excluded.label, visibility = excluded.visibility
    where t.home_table in (excluded.home_table, 'ident.things');
  if not found then raise exception 'UUID % already belongs to another record', v_uuid using errcode = '23505'; end if;
  perform core.set_single_edge(v_uuid, s.entity_type, s.owner_relation, v_owner, 'person',
    case v_visibility when 'private' then 'owner_only' when 'team' then 'team' else 'members' end);
  return v_uuid;
end $$;

-- A person typed as a name gets one unclaimed, private node for that horse owner, used on all of the owner's horses.
create function core.typed_name_node(p_row jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uuid uuid; v_owner uuid; v_name text := nullif(btrim(regexp_replace(coalesce(p_row ->> 'party_name', ''), '\s+', ' ', 'g')), '');
begin
  if v_name is null or p_row ->> 'party_user_id' is not null or p_row ->> 'party_profile_id' is not null then return null; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = (p_row ->> 'animal_id')::uuid;
  insert into ident.things as t (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id, label, visibility)
  values (gen_random_uuid(), 'person', 'typed_name', 'horsegpt.animal_ties', coalesce(v_owner::text, '') || ':' || lower(v_name),
          'unclaimed', v_owner, v_name, 'private')
  on conflict (home_table, home_key) do update set label = excluded.label
  returning t.thing_uuid into v_uuid;
  return v_uuid;
end $$;

create or replace function core.sync_links(p_table text, p_row jsonb, p_deleted boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p core.graph_pathways; v_key text; v_from uuid; v_to uuid; v_targets uuid[]; v_start timestamptz; v_end timestamptz;
  v_ends date; v_visibility text := p_row ->> 'visibility'; v_scope text; v_from_type text; v_to_type text; v_keep boolean;
begin
  -- A record's own node keeps its links for as long as the record exists, so an ended lease or old booking can still be followed.
  v_keep := exists (select 1 from core.node_sources n where n.home_table = p_table and n.private_links);
  if not v_keep then v_ends := coalesce(p_row ->> 'end_date', p_row ->> 'ended_on', p_row ->> 'removed_at')::date; end if;
  if p_table = 'animal_ties' and not p_deleted then
    p_row := p_row || jsonb_build_object('typed_name_uuid', core.typed_name_node(p_row));
  end if;
  for p in select * from core.graph_pathways g where g.source_table = p_table order by g.pathway_key loop
    select p.pathway_key || ':' || string_agg(coalesce(p_row ->> k, ''), ':' order by n) into v_key
      from unnest(p.key_columns) with ordinality as c(k, n);
    v_from := (p_row ->> p.from_column)::uuid;
    v_start := (p_row ->> p.start_column)::timestamptz;
    v_end := case when p.valid_months is null then v_ends::timestamptz
                  else coalesce((p_row ->> 'expires_on')::timestamptz, v_start + make_interval(months => p.valid_months)) end;
    v_targets := '{}';
    if not p_deleted and p.enabled and (p.match_row is null or p_row @> p.match_row) and (v_end is null or v_end > now())
       and (v_keep or not (p_row ? 'accepted_at' and p_row ->> 'accepted_at' is null))
       and (p.skip_result is null or coalesce(p_row #>> '{details,result}', '') !~* p.skip_result) then
      select t.entity_type into v_from_type from ident.things t where t.thing_uuid = v_from;
      if found and p.to_table is not null then
        -- A row of a giant list becomes a node the first time another record points at it.
        perform core.register_on_demand((p_row ->> c)::uuid) from unnest(p.to_columns) c
          where p_row ->> c is not null
            and exists (select 1 from core.node_sources n where n.home_table = p.to_table and n.on_demand)
            and not exists (select 1 from ident.things t where t.home_table = 'horsegpt.' || p.to_table and t.home_key = p_row ->> c);
        select coalesce(array_agg(distinct t.thing_uuid), '{}') into v_targets
          from unnest(p.to_columns) c
          join ident.things t on t.home_table = 'horsegpt.' || p.to_table and t.home_key = p_row ->> c
         where t.thing_uuid <> v_from;
      elsif found then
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
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_id_column text; v_demand boolean; v_uuid uuid;
begin
  if tg_op = 'DELETE' then
    select n.id_column, n.on_demand into v_id_column, v_demand from core.node_sources n where n.home_table = tg_table_name;
    if v_id_column is not null then
      select t.thing_uuid into v_uuid from ident.things t
       where t.thing_uuid = (v_row ->> v_id_column)::uuid and t.home_table = 'horsegpt.' || tg_table_name;
    end if;
    if v_demand and v_uuid is null then return null; end if;
    perform core.sync_links(tg_table_name, v_row, true);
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
          jsonb_build_object('table', tg_table_name, 'id', coalesce(v_row ->> 'id', v_row ->> 'row_uuid'), 'op', tg_op), sqlerrm)
  on conflict (dedupe_key) do nothing;
  return null;
end $$;

-- A report, block, vote or note about someone is a node too. Its links must not show up for the person it is about.
create function core.links_are_private(p_from uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ident.things t join core.node_sources n on t.home_table = 'horsegpt.' || n.home_table
                  where t.thing_uuid = p_from and n.private_links);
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
         and (t.thing_uuid = p_from or not core.links_are_private(p_from))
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
revoke all on function core.typed_name_node(jsonb) from public, anon, authenticated;
revoke all on function core.links_are_private(uuid) from public, anon, authenticated;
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
    when 'belongs_to' then 'has' when 'involves' then 'involved_in' when 'created_by' then 'created'
    when 'recorded_by' then 'recorded' when 'uploaded_by' then 'uploaded' when 'saved_by' then 'saved'
    when 'logged_by' then 'logged' when 'held_by' then 'holds'
    else 'inverse_' || coalesce(p_relation, 'link')
  end;
$$;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('academy_explainers', 'id', '{id}', 'document_artifact', 'academy_explainer', null, 'title', null, 'belongs_to', true, false, 'Rows of academy explainers'),
  ('acrebook_parcels', 'id', '{id}', 'land_parcel_paddock', 'acrebook_parcel', 'kind', null, 'owner_id', 'owned_by', true, false, 'Rows of acrebook parcels'),
  ('add_later', 'row_uuid', '{user_id,question_id}', 'document_artifact', 'add_later', null, null, 'user_id', 'belongs_to', true, false, 'Rows of add later'),
  ('admin_alerts', 'id', '{id}', 'document_artifact', 'admin_alert', 'kind', null, null, 'belongs_to', true, false, 'Rows of admin alerts'),
  ('admin_webauthn_credentials', 'id', '{id}', 'document_artifact', 'admin_webauthn_credential', null, null, 'user_id', 'belongs_to', true, false, 'Rows of admin webauthn credentials'),
  ('admins', 'row_uuid', '{user_id}', 'team_role', 'admin', null, null, 'user_id', 'belongs_to', true, false, 'Rows of admins'),
  ('affiliate_downline', 'id', '{id}', 'smart_link_campaign', 'affiliate_downline', null, null, null, 'belongs_to', true, false, 'Rows of affiliate downline'),
  ('affiliate_gate2', 'id', '{id}', 'financial_ledger_entry', 'affiliate_gate2', null, null, 'owner_id', 'owned_by', true, false, 'Rows of affiliate gate2'),
  ('affiliate_ledger', 'id', '{id}', 'financial_ledger_entry', 'affiliate_ledger', null, null, null, 'belongs_to', true, false, 'Rows of affiliate ledger'),
  ('affiliate_tax_year', 'id', '{id}', 'financial_ledger_entry', 'affiliate_tax_year', null, null, 'user_id', 'belongs_to', true, false, 'Rows of affiliate tax year'),
  ('agent_action_undo', 'id', '{id}', 'document_artifact', 'agent_action_undo', null, null, 'user_id', 'belongs_to', true, false, 'Rows of agent action undo'),
  ('agent_actions', 'id', '{id}', 'document_artifact', 'agent_action', null, null, 'user_id', 'belongs_to', true, false, 'Rows of agent actions'),
  ('ai_accounts', 'id', '{id}', 'document_artifact', 'ai_account', 'kind', 'label', null, 'belongs_to', true, false, 'Rows of ai accounts'),
  ('ai_alerts', 'id', '{id}', 'document_artifact', 'ai_alert', 'kind', null, null, 'belongs_to', true, true, 'Rows of ai alerts, made a node when first looked up or linked'),
  ('ai_assistants', 'id', '{id}', 'document_artifact', 'ai_assistant', null, 'label', null, 'belongs_to', true, false, 'Rows of ai assistants'),
  ('ai_helpers', 'row_uuid', '{area_code}', 'document_artifact', 'ai_helper', null, 'label', null, 'belongs_to', true, false, 'Rows of ai helpers'),
  ('ai_jobs', 'row_uuid', '{job}', 'document_artifact', 'ai_job', null, 'label', null, 'belongs_to', true, false, 'Rows of ai jobs'),
  ('ai_models', 'id', '{id}', 'document_artifact', 'ai_model', null, null, null, 'belongs_to', true, false, 'Rows of ai models'),
  ('ai_preset_models', 'row_uuid', '{preset_slug,model_id}', 'document_artifact', 'ai_preset_model', null, null, null, 'belongs_to', true, false, 'Rows of ai preset models'),
  ('ai_presets', 'row_uuid', '{slug}', 'document_artifact', 'ai_preset', null, null, null, 'belongs_to', true, false, 'Rows of ai presets'),
  ('ai_reviews', 'id', '{id}', 'document_artifact', 'ai_review', 'kind', null, 'user_id', 'belongs_to', true, false, 'Rows of ai reviews'),
  ('ai_runtime_settings', 'id', '{id}', 'document_artifact', 'ai_runtime_setting', null, 'label', null, 'belongs_to', true, false, 'Rows of ai runtime settings'),
  ('ai_specialists', 'id', '{id}', 'document_artifact', 'ai_specialist', null, 'label', null, 'belongs_to', true, false, 'Rows of ai specialists'),
  ('ai_tool_registry', 'id', '{id}', 'document_artifact', 'ai_tool_registry', null, null, null, 'belongs_to', true, false, 'Rows of ai tool registry'),
  ('ai_usage', 'row_uuid', '{id}', 'document_artifact', 'ai_usage', null, null, null, 'belongs_to', true, true, 'Rows of ai usage, made a node when first looked up or linked'),
  ('ancestor_stubs', 'id', '{id}', 'identity_genetic_record', 'ancestor_stub', null, null, null, 'belongs_to', true, false, 'Rows of ancestor stubs'),
  ('animal_disputes', 'id', '{id}', 'document_artifact', 'animal_dispute', null, null, 'opened_by', 'belongs_to', true, false, 'Rows of animal disputes'),
  ('animal_leases', 'id', '{id}', 'contract_legal_waiver', 'animal_lease', 'kind', null, 'lessee_user_id', 'belongs_to', true, false, 'Rows of animal leases'),
  ('animal_liens', 'id', '{id}', 'financial_ledger_entry', 'animal_lien', null, null, null, 'belongs_to', true, false, 'Rows of animal liens'),
  ('animal_photos', 'id', '{id}', 'post_media_content', 'animal_photo', null, null, null, 'belongs_to', true, false, 'Rows of animal photos'),
  ('animal_transfers', 'id', '{id}', 'contract_legal_waiver', 'animal_transfer', 'kind', null, 'created_by', 'created_by', true, false, 'Rows of animal transfers'),
  ('answer_cache', 'id', '{id}', 'document_artifact', 'answer_cache', null, null, null, 'belongs_to', true, true, 'Rows of answer cache, made a node when first looked up or linked'),
  ('answer_cache_deps', 'id', '{id}', 'document_artifact', 'answer_cache_dep', null, null, null, 'belongs_to', true, true, 'Rows of answer cache deps, made a node when first looked up or linked'),
  ('answer_feedback', 'id', '{id}', 'document_artifact', 'answer_feedback', null, null, 'giver', 'belongs_to', true, false, 'Rows of answer feedback'),
  ('answer_reports', 'id', '{id}', 'document_artifact', 'answer_report', null, null, 'reporter', 'belongs_to', true, false, 'Rows of answer reports'),
  ('answer_reward_credits', 'id', '{id}', 'document_artifact', 'answer_reward_credit', null, null, 'user_id', 'belongs_to', true, false, 'Rows of answer reward credits'),
  ('answer_test_questions', 'row_uuid', '{id}', 'document_artifact', 'answer_test_question', null, null, null, 'belongs_to', true, false, 'Rows of answer test questions'),
  ('answer_test_results', 'row_uuid', '{run_id,question_id}', 'document_artifact', 'answer_test_result', null, null, null, 'belongs_to', true, false, 'Rows of answer test results'),
  ('answer_test_runs', 'id', '{id}', 'document_artifact', 'answer_test_run', null, null, null, 'belongs_to', true, false, 'Rows of answer test runs'),
  ('app_runs', 'id', '{id}', 'entry_run_result', 'app_run', null, null, 'owner_id', 'owned_by', true, false, 'Rows of app runs'),
  ('area_helpers', 'row_uuid', '{area_code}', 'document_artifact', 'area_helper', null, null, null, 'belongs_to', true, false, 'Rows of area helpers'),
  ('area_suggestion_votes', 'row_uuid', '{suggestion_id,voter_id}', 'document_artifact', 'area_suggestion_vote', null, null, 'voter_id', 'belongs_to', true, false, 'Rows of area suggestion votes'),
  ('area_suggestions', 'id', '{id}', 'document_artifact', 'area_suggestion', null, null, null, 'belongs_to', true, false, 'Rows of area suggestions'),
  ('arena_designs', 'id', '{id}', 'place_venue', 'arena_design', 'kind', 'title', 'user_id', 'belongs_to', true, false, 'Rows of arena designs'),
  ('arena_layouts', 'id', '{id}', 'place_venue', 'arena_layout', 'kind', 'name', 'user_id', 'belongs_to', true, false, 'Rows of arena layouts'),
  ('auction_bids', 'id', '{id}', 'listing_offer_order', 'auction_bid', null, null, null, 'created_by', true, false, 'Rows of auction bids'),
  ('auction_lots', 'id', '{id}', 'listing_offer_order', 'auction_lot', null, null, null, 'belongs_to', true, false, 'Rows of auction lots'),
  ('auctions', 'id', '{id}', 'listing_offer_order', 'auction', null, 'title', 'host_id', 'belongs_to', true, false, 'Rows of auctions'),
  ('audit_log', 'row_uuid', '{id}', 'document_artifact', 'audit_log', null, null, null, 'belongs_to', true, true, 'Rows of audit log, made a node when first looked up or linked'),
  ('barn_announcements', 'id', '{id}', 'document_artifact', 'barn_announcement', null, 'title', null, 'belongs_to', true, false, 'Rows of barn announcements'),
  ('barn_cameras', 'id', '{id}', 'place_venue', 'barn_camera', 'kind', 'name', 'created_by', 'created_by', true, false, 'Rows of barn cameras'),
  ('barn_messages', 'id', '{id}', 'post_media_content', 'barn_message', null, null, 'sender_id', 'belongs_to', true, false, 'Rows of barn messages'),
  ('barnboss_chores', 'id', '{id}', 'task_schedule_trip', 'barnboss_chore', null, 'title', 'owner_id', 'owned_by', true, false, 'Rows of barnboss chores'),
  ('barnboss_feed_boards', 'id', '{id}', 'task_schedule_trip', 'barnboss_feed_board', null, null, 'owner_id', 'owned_by', true, false, 'Rows of barnboss feed boards'),
  ('barnboss_free_text', 'id', '{id}', 'document_artifact', 'barnboss_free_text', 'kind', null, 'owner_id', 'owned_by', true, false, 'Rows of barnboss free text'),
  ('barnboss_outbox', 'id', '{id}', 'document_artifact', 'barnboss_outbox', null, null, 'owner_id', 'owned_by', true, true, 'Rows of barnboss outbox, made a node when first looked up or linked'),
  ('barnkit_items', 'id', '{id}', 'equipment_vehicle', 'barnkit_item', null, null, 'owner_id', 'owned_by', true, false, 'Rows of barnkit items'),
  ('barnledger_categories', 'id', '{id}', 'financial_ledger_entry', 'barnledger_category', 'kind', 'label', null, 'belongs_to', true, false, 'Rows of barnledger categories'),
  ('barnledger_entries', 'id', '{id}', 'financial_ledger_entry', 'barnledger_entry', null, null, 'owner_id', 'owned_by', true, false, 'Rows of barnledger entries'),
  ('barnledger_invoices', 'id', '{id}', 'financial_ledger_entry', 'barnledger_invoice', null, null, 'owner_id', 'owned_by', true, false, 'Rows of barnledger invoices'),
  ('barnledger_mileage', 'id', '{id}', 'financial_ledger_entry', 'barnledger_mileage', null, null, 'owner_id', 'owned_by', true, false, 'Rows of barnledger mileage'),
  ('barnledger_receipts', 'id', '{id}', 'financial_ledger_entry', 'barnledger_receipt', null, null, 'owner_id', 'owned_by', true, false, 'Rows of barnledger receipts'),
  ('barnline_messages', 'id', '{id}', 'post_media_content', 'barnline_message', null, null, null, 'belongs_to', true, false, 'Rows of barnline messages'),
  ('barnline_threads', 'id', '{id}', 'post_media_content', 'barnline_thread', null, null, null, 'belongs_to', true, false, 'Rows of barnline threads'),
  ('barnpets_animals', 'id', '{id}', 'animal', 'barnpets_animal', null, null, 'owner_id', 'owned_by', true, false, 'Rows of barnpets animals'),
  ('billing_notices_sent', 'row_uuid', '{subscription_id,kind,due_at}', 'financial_ledger_entry', 'billing_notices_sent', 'kind', null, null, 'belongs_to', true, true, 'Rows of billing notices sent, made a node when first looked up or linked'),
  ('blocks', 'row_uuid', '{blocker,blocked}', 'crm_subscription_consent', 'block', null, null, 'blocker', 'belongs_to', true, false, 'Rows of blocks'),
  ('bloodline_watches', 'id', '{id}', 'identity_genetic_record', 'bloodline_watche', null, null, 'owner_id', 'owned_by', true, false, 'Rows of bloodline watches'),
  ('board_plans', 'id', '{id}', 'task_schedule_trip', 'board_plan', null, null, null, 'belongs_to', true, false, 'Rows of board plans'),
  ('booking_offers', 'id', '{id}', 'listing_offer_order', 'booking_offer', 'kind', 'title', 'owner_id', 'owned_by', true, false, 'Rows of booking offers'),
  ('booking_slots', 'id', '{id}', 'listing_offer_order', 'booking_slot', 'kind', null, null, 'belongs_to', true, false, 'Rows of booking slots'),
  ('bookings', 'id', '{id}', 'listing_offer_order', 'booking', 'kind', null, 'booked_by', 'belongs_to', true, false, 'Rows of bookings'),
  ('brandbook_marks', 'id', '{id}', 'identity_genetic_record', 'brandbook_mark', null, null, 'owner_id', 'owned_by', true, false, 'Rows of brandbook marks'),
  ('builder_runs', 'id', '{id}', 'document_artifact', 'builder_run', null, null, null, 'belongs_to', true, false, 'Rows of builder runs'),
  ('business_ai_questions', 'id', '{id}', 'document_artifact', 'business_ai_question', null, null, 'user_id', 'belongs_to', true, false, 'Rows of business ai questions'),
  ('business_enquiries', 'id', '{id}', 'document_artifact', 'business_enquiry', null, null, 'user_id', 'belongs_to', true, false, 'Rows of business enquiries'),
  ('business_links', 'id', '{id}', 'document_artifact', 'business_link', null, null, 'user_id', 'belongs_to', true, false, 'Rows of business links'),
  ('business_scheduled_posts', 'id', '{id}', 'post_media_content', 'business_scheduled_post', null, null, 'created_by', 'created_by', true, false, 'Rows of business scheduled posts'),
  ('business_team_roles', 'id', '{id}', 'team_role', 'business_team_role', null, null, 'user_id', 'belongs_to', true, false, 'Rows of business team roles'),
  ('calendar_event_animals', 'row_uuid', '{event_id,animal_id}', 'task_schedule_trip', 'calendar_event_animal', null, null, null, 'belongs_to', true, false, 'Rows of calendar event animals'),
  ('calendar_feeds', 'id', '{id}', 'task_schedule_trip', 'calendar_feed', null, 'label', 'user_id', 'belongs_to', true, false, 'Rows of calendar feeds'),
  ('calendar_occurrences', 'id', '{id}', 'task_schedule_trip', 'calendar_occurrence', null, null, null, 'belongs_to', true, false, 'Rows of calendar occurrences'),
  ('care_helper_asks', 'id', '{id}', 'health_compliance_cert', 'care_helper_ask', null, null, 'user_id', 'belongs_to', true, false, 'Rows of care helper asks'),
  ('care_invites', 'id', '{id}', 'health_compliance_cert', 'care_invite', null, 'label', null, 'belongs_to', true, false, 'Rows of care invites'),
  ('care_notification_prefs', 'row_uuid', '{user_id,kind}', 'health_compliance_cert', 'care_notification_pref', 'kind', null, 'user_id', 'belongs_to', true, false, 'Rows of care notification prefs'),
  ('care_notifications', 'id', '{id}', 'health_compliance_cert', 'care_notification', 'kind', 'title', 'user_id', 'belongs_to', true, true, 'Rows of care notifications, made a node when first looked up or linked'),
  ('care_record_kinds', 'row_uuid', '{kind}', 'health_compliance_cert', 'care_record_kind', 'kind', 'name', null, 'belongs_to', true, false, 'Rows of care record kinds'),
  ('cash_transfers', 'id', '{id}', 'financial_ledger_entry', 'cash_transfer', 'kind', null, 'from_owner_id', 'belongs_to', true, false, 'Rows of cash transfers'),
  ('cash_wallets', 'id', '{id}', 'financial_ledger_entry', 'cash_wallet', null, null, 'owner_id', 'owned_by', true, false, 'Rows of cash wallets'),
  ('change_requests', 'id', '{id}', 'task_schedule_trip', 'change_request', 'kind', null, null, 'belongs_to', true, false, 'Rows of change requests'),
  ('chat_stops', 'row_uuid', '{conversation_id}', 'document_artifact', 'chat_stop', null, null, null, 'belongs_to', true, true, 'Rows of chat stops, made a node when first looked up or linked'),
  ('checklist_ticks', 'id', '{id}', 'task_schedule_trip', 'checklist_tick', null, null, null, 'belongs_to', true, false, 'Rows of checklist ticks'),
  ('checklists', 'id', '{id}', 'task_schedule_trip', 'checklist', null, 'name', null, 'belongs_to', true, false, 'Rows of checklists'),
  ('checkout_intents', 'id', '{id}', 'financial_ledger_entry', 'checkout_intent', null, null, 'account_id', 'belongs_to', true, false, 'Rows of checkout intents'),
  ('claim_match_queue', 'id', '{id}', 'identity_genetic_record', 'claim_match_queue', null, null, 'user_id', 'belongs_to', true, false, 'Rows of claim match queue'),
  ('class_divisions', 'id', '{id}', 'entry_run_result', 'class_division', null, null, null, 'belongs_to', true, false, 'Rows of class divisions'),
  ('client_contracts', 'id', '{id}', 'contract_legal_waiver', 'client_contract', 'kind', 'title', null, 'belongs_to', true, false, 'Rows of client contracts'),
  ('club_barns', 'id', '{id}', 'organization', 'club_barn', null, 'title', null, 'belongs_to', true, false, 'Rows of club barns'),
  ('commerce_rules', 'id', '{id}', 'financial_ledger_entry', 'commerce_rule', null, 'label', null, 'belongs_to', true, false, 'Rows of commerce rules'),
  ('contact_optouts', 'row_uuid', '{user_id}', 'crm_subscription_consent', 'contact_optout', null, null, 'user_id', 'belongs_to', true, false, 'Rows of contact optouts'),
  ('corral_groups', 'id', '{id}', 'organization', 'corral_group', null, 'title', null, 'belongs_to', true, false, 'Rows of corral groups'),
  ('corral_live_rooms', 'id', '{id}', 'post_media_content', 'corral_live_room', null, 'title', null, 'belongs_to', true, false, 'Rows of corral live rooms'),
  ('corral_posts', 'id', '{id}', 'post_media_content', 'corral_post', null, null, 'author_id', 'created_by', true, false, 'Rows of corral posts'),
  ('countertop_tickets', 'id', '{id}', 'task_schedule_trip', 'countertop_ticket', null, null, 'owner_id', 'owned_by', true, false, 'Rows of countertop tickets'),
  ('country_allowlist', 'id', '{id}', 'document_artifact', 'country_allowlist', null, null, null, 'belongs_to', true, false, 'Rows of country allowlist'),
  ('creator_earnings', 'id', '{id}', 'financial_ledger_entry', 'creator_earning', null, null, 'creator_id', 'belongs_to', true, false, 'Rows of creator earnings'),
  ('crewpay_runs', 'id', '{id}', 'financial_ledger_entry', 'crewpay_run', null, null, 'owner_id', 'owned_by', true, false, 'Rows of crewpay runs'),
  ('crm_broadcasts', 'id', '{id}', 'crm_subscription_consent', 'crm_broadcast', null, null, 'created_by', 'created_by', true, false, 'Rows of crm broadcasts'),
  ('crm_export_audit', 'id', '{id}', 'crm_subscription_consent', 'crm_export_audit', null, null, null, 'belongs_to', true, false, 'Rows of crm export audit'),
  ('crm_export_tokens', 'id', '{id}', 'crm_subscription_consent', 'crm_export_token', null, null, null, 'belongs_to', true, false, 'Rows of crm export tokens'),
  ('crm_follows', 'id', '{id}', 'crm_subscription_consent', 'crm_follow', null, null, 'follower_id', 'belongs_to', true, false, 'Rows of crm follows'),
  ('crm_subscriptions', 'id', '{id}', 'financial_ledger_entry', 'crm_subscription', null, null, 'user_id', 'belongs_to', true, false, 'Rows of crm subscriptions'),
  ('crm_who_has_me', 'id', '{id}', 'crm_subscription_consent', 'crm_who_has_me', null, null, 'member_id', 'belongs_to', true, false, 'Rows of crm who has me'),
  ('data_fix_events', 'row_uuid', '{id}', 'document_artifact', 'data_fix_event', null, null, null, 'belongs_to', true, false, 'Rows of data fix events'),
  ('data_fixes', 'id', '{id}', 'document_artifact', 'data_fixe', 'kind', 'label', 'reporter', 'belongs_to', true, false, 'Rows of data fixes'),
  ('data_requests', 'id', '{id}', 'task_schedule_trip', 'data_request', 'kind', null, 'user_id', 'belongs_to', true, false, 'Rows of data requests'),
  ('data_sources', 'id', '{id}', 'document_artifact', 'data_source', 'kind', 'name', null, 'belongs_to', true, false, 'Rows of data sources'),
  ('daysheet_action_cards', 'id', '{id}', 'task_schedule_trip', 'daysheet_action_card', null, 'title', 'owner_id', 'owned_by', true, false, 'Rows of daysheet action cards'),
  ('daysheet_staff_reminders', 'id', '{id}', 'team_role', 'daysheet_staff_reminder', null, 'title', 'owner_id', 'owned_by', true, false, 'Rows of daysheet staff reminders'),
  ('daysheet_voice_logs', 'id', '{id}', 'post_media_content', 'daysheet_voice_log', null, null, 'owner_id', 'owned_by', true, false, 'Rows of daysheet voice logs'),
  ('dealpapers', 'id', '{id}', 'contract_legal_waiver', 'dealpaper', 'kind', null, 'owner_id', 'owned_by', true, false, 'Rows of dealpapers'),
  ('delegates', 'row_uuid', '{owner_id,delegate_id}', 'team_role', 'delegate', null, null, 'owner_id', 'owned_by', true, false, 'Rows of delegates'),
  ('directory_claim_invites', 'id', '{id}', 'smart_link_campaign', 'directory_claim_invite', null, null, null, 'belongs_to', true, false, 'Rows of directory claim invites'),
  ('edit_registry', 'id', '{id}', 'document_artifact', 'edit_registry', null, null, null, 'belongs_to', true, false, 'Rows of edit registry'),
  ('entry_extras', 'id', '{id}', 'entry_run_result', 'entry_extra', null, null, 'entrant_id', 'entered_by', true, false, 'Rows of entry extras'),
  ('evening_reports', 'id', '{id}', 'document_artifact', 'evening_report', null, null, null, 'belongs_to', true, false, 'Rows of evening reports'),
  ('event_claims', 'id', '{id}', 'event_show', 'event_claim', null, null, 'claimer', 'belongs_to', true, false, 'Rows of event claims'),
  ('event_extras', 'id', '{id}', 'event_show', 'event_extra', 'kind', 'label', null, 'belongs_to', true, false, 'Rows of event extras'),
  ('event_reminders', 'id', '{id}', 'event_show', 'event_reminder', null, null, 'user_id', 'belongs_to', true, false, 'Rows of event reminders'),
  ('event_rsvps', 'row_uuid', '{event_id,user_id}', 'event_show', 'event_rsvp', null, null, 'user_id', 'belongs_to', true, false, 'Rows of event rsvps'),
  ('event_sanctions', 'id', '{id}', 'event_show', 'event_sanction', null, null, null, 'belongs_to', true, false, 'Rows of event sanctions'),
  ('event_saves', 'row_uuid', '{event_id,user_id}', 'event_show', 'event_save', null, null, 'user_id', 'belongs_to', true, false, 'Rows of event saves'),
  ('event_schedule', 'id', '{id}', 'event_show', 'event_schedule', null, 'label', null, 'belongs_to', true, false, 'Rows of event schedule'),
  ('event_sponsors', 'id', '{id}', 'event_show', 'event_sponsor', null, 'name', null, 'belongs_to', true, false, 'Rows of event sponsors'),
  ('event_staff', 'row_uuid', '{event_id,user_id,role}', 'event_show', 'event_staff', null, null, 'user_id', 'belongs_to', true, false, 'Rows of event staff'),
  ('event_streams', 'id', '{id}', 'event_show', 'event_stream', 'kind', 'title', null, 'belongs_to', true, false, 'Rows of event streams'),
  ('event_ticket_orders', 'id', '{id}', 'event_show', 'event_ticket_order', null, null, 'buyer_id', 'belongs_to', true, false, 'Rows of event ticket orders'),
  ('event_ticket_types', 'id', '{id}', 'event_show', 'event_ticket_type', null, 'name', null, 'belongs_to', true, false, 'Rows of event ticket types'),
  ('event_updates', 'id', '{id}', 'event_show', 'event_update', 'kind', null, null, 'belongs_to', true, false, 'Rows of event updates'),
  ('event_visit_info', 'row_uuid', '{event_id}', 'event_show', 'event_visit_info', null, null, null, 'belongs_to', true, false, 'Rows of event visit info'),
  ('expense_splits', 'row_uuid', '{expense_id,animal_id}', 'financial_ledger_entry', 'expense_split', null, null, null, 'belongs_to', true, false, 'Rows of expense splits'),
  ('extraction_jobs', 'id', '{id}', 'task_schedule_trip', 'extraction_job', null, null, 'owner_id', 'owned_by', true, false, 'Rows of extraction jobs'),
  ('fact_change_log', 'row_uuid', '{id}', 'document_artifact', 'fact_change_log', null, null, null, 'belongs_to', true, true, 'Rows of fact change log, made a node when first looked up or linked'),
  ('fact_disputes', 'id', '{id}', 'document_artifact', 'fact_dispute', null, null, 'opened_by', 'belongs_to', true, false, 'Rows of fact disputes'),
  ('fact_proposals', 'id', '{id}', 'document_artifact', 'fact_proposal', null, null, null, 'belongs_to', true, false, 'Rows of fact proposals'),
  ('fact_votes', 'row_uuid', '{fact_id,voter}', 'document_artifact', 'fact_vote', null, null, 'voter', 'belongs_to', true, false, 'Rows of fact votes'),
  ('facts', 'id', '{id}', 'document_artifact', 'fact', null, null, 'created_by', 'created_by', true, false, 'Rows of facts'),
  ('fan_scores', 'row_uuid', '{user_id,result_id}', 'entry_run_result', 'fan_score', null, null, 'user_id', 'belongs_to', true, false, 'Rows of fan scores'),
  ('fantasy_picks', 'id', '{id}', 'entry_run_result', 'fantasy_pick', null, null, 'user_id', 'belongs_to', true, false, 'Rows of fantasy picks'),
  ('farmfund_shares', 'id', '{id}', 'team_role', 'farmfund_share', null, null, 'owner_id', 'owned_by', true, false, 'Rows of farmfund shares'),
  ('feature_flags', 'row_uuid', '{key}', 'document_artifact', 'feature_flag', null, null, null, 'belongs_to', true, false, 'Rows of feature flags'),
  ('feature_switches', 'row_uuid', '{key}', 'document_artifact', 'feature_switche', null, null, null, 'belongs_to', true, false, 'Rows of feature switches'),
  ('features', 'row_uuid', '{key}', 'document_artifact', 'feature', null, 'name', null, 'belongs_to', true, false, 'Rows of features'),
  ('feed_items', 'id', '{id}', 'task_schedule_trip', 'feed_item', 'kind', null, null, 'belongs_to', true, false, 'Rows of feed items'),
  ('feed_plans', 'id', '{id}', 'task_schedule_trip', 'feed_plan', null, null, null, 'belongs_to', true, false, 'Rows of feed plans'),
  ('feed_ticks', 'id', '{id}', 'task_schedule_trip', 'feed_tick', null, null, null, 'belongs_to', true, false, 'Rows of feed ticks'),
  ('field_corrections', 'id', '{id}', 'document_artifact', 'field_correction', null, null, null, 'belongs_to', true, false, 'Rows of field corrections'),
  ('field_privacy', 'row_uuid', '{user_id,field}', 'crm_subscription_consent', 'field_privacy', null, null, 'user_id', 'belongs_to', true, false, 'Rows of field privacy'),
  ('format_profiles', 'id', '{id}', 'document_artifact', 'format_profile', null, 'name', null, 'belongs_to', true, false, 'Rows of format profiles'),
  ('fundraiser_donations', 'id', '{id}', 'financial_ledger_entry', 'fundraiser_donation', null, null, 'donor_id', 'belongs_to', true, false, 'Rows of fundraiser donations'),
  ('fundraisers', 'id', '{id}', 'listing_offer_order', 'fundraiser', null, 'title', null, 'belongs_to', true, false, 'Rows of fundraisers'),
  ('glossary_terms', 'id', '{id}', 'document_artifact', 'glossary_term', null, null, null, 'belongs_to', true, false, 'Rows of glossary terms'),
  ('goal_logs', 'id', '{id}', 'task_schedule_trip', 'goal_log', null, null, 'user_id', 'belongs_to', true, false, 'Rows of goal logs'),
  ('group_members', 'row_uuid', '{group_id,user_id}', 'team_role', 'group_member', null, null, 'user_id', 'belongs_to', true, false, 'Rows of group members'),
  ('group_posts', 'id', '{id}', 'post_media_content', 'group_post', null, null, 'author', 'posted_by', true, false, 'Rows of group posts'),
  ('handles', 'row_uuid', '{handle}', 'document_artifact', 'handle', null, null, 'owner_id', 'owned_by', true, false, 'Rows of handles'),
  ('haul_posts', 'id', '{id}', 'listing_offer_order', 'haul_post', 'kind', null, 'created_by', 'created_by', true, false, 'Rows of haul posts'),
  ('haul_trip_shares', 'id', '{id}', 'team_role', 'haul_trip_share', null, null, 'user_id', 'belongs_to', true, false, 'Rows of haul trip shares'),
  ('haulroute_roster', 'id', '{id}', 'herd_or_lot', 'haulroute_roster', null, null, 'owner_id', 'owned_by', true, false, 'Rows of haulroute roster'),
  ('haulroute_trips', 'id', '{id}', 'task_schedule_trip', 'haulroute_trip', null, 'title', 'owner_id', 'owned_by', true, false, 'Rows of haulroute trips'),
  ('hayfield_lots', 'id', '{id}', 'land_parcel_paddock', 'hayfield_lot', null, null, 'owner_id', 'owned_by', true, false, 'Rows of hayfield lots'),
  ('help_articles', 'id', '{id}', 'document_artifact', 'help_article', null, 'title', null, 'belongs_to', true, false, 'Rows of help articles'),
  ('helper_questions', 'row_uuid', '{id}', 'document_artifact', 'helper_question', null, null, null, 'belongs_to', true, false, 'Rows of helper questions'),
  ('helper_rules', 'id', '{id}', 'document_artifact', 'helper_rule', null, null, null, 'belongs_to', true, false, 'Rows of helper rules'),
  ('herdbook_animals', 'id', '{id}', 'animal', 'herdbook_animal', null, null, 'owner_id', 'owned_by', true, false, 'Rows of herdbook animals'),
  ('homestead_places', 'id', '{id}', 'land_parcel_paddock', 'homestead_place', null, null, 'owner_id', 'owned_by', true, false, 'Rows of homestead places'),
  ('horse_field_settings', 'row_uuid', '{animal_id,group_key}', 'document_artifact', 'horse_field_setting', null, null, null, 'belongs_to', true, false, 'Rows of horse field settings'),
  ('horse_limits', 'row_uuid', '{animal_id}', 'document_artifact', 'horse_limit', null, null, 'user_id', 'belongs_to', true, false, 'Rows of horse limits'),
  ('horse_links', 'id', '{id}', 'identity_genetic_record', 'horse_link', null, null, null, 'belongs_to', true, false, 'Rows of horse links'),
  ('horse_name_aliases', 'id', '{id}', 'identity_genetic_record', 'horse_name_aliase', null, null, null, 'belongs_to', true, false, 'Rows of horse name aliases'),
  ('horse_ownership_shares', 'id', '{id}', 'contract_legal_waiver', 'horse_ownership_share', null, null, 'user_id', 'belongs_to', true, false, 'Rows of horse ownership shares'),
  ('horse_revisions', 'row_uuid', '{id}', 'identity_genetic_record', 'horse_revision', null, null, null, 'belongs_to', true, false, 'Rows of horse revisions'),
  ('horse_shares', 'row_uuid', '{animal_id,user_id}', 'team_role', 'horse_share', null, null, 'user_id', 'belongs_to', true, false, 'Rows of horse shares'),
  ('horse_uses', 'id', '{id}', 'document_artifact', 'horse_use', 'kind', null, 'user_id', 'belongs_to', true, false, 'Rows of horse uses'),
  ('horsepages_listings', 'id', '{id}', 'listing_offer_order', 'horsepages_listing', 'kind', 'title', null, 'belongs_to', true, false, 'Rows of horsepages listings'),
  ('idempotency_keys', 'id', '{id}', 'document_artifact', 'idempotency_key', null, null, null, 'belongs_to', true, true, 'Rows of idempotency keys, made a node when first looked up or linked'),
  ('impersonation_sessions', 'id', '{id}', 'document_artifact', 'impersonation_session', null, null, 'member_id', 'belongs_to', true, false, 'Rows of impersonation sessions'),
  ('ingest_runs', 'id', '{id}', 'entry_run_result', 'ingest_run', null, null, null, 'belongs_to', true, false, 'Rows of ingest runs'),
  ('ingest_scrapers', 'id', '{id}', 'document_artifact', 'ingest_scraper', null, 'label', null, 'belongs_to', true, false, 'Rows of ingest scrapers'),
  ('inventory_items', 'id', '{id}', 'equipment_vehicle', 'inventory_item', 'kind', 'name', null, 'belongs_to', true, false, 'Rows of inventory items'),
  ('invite_links', 'id', '{id}', 'smart_link_campaign', 'invite_link', null, 'label', null, 'belongs_to', true, false, 'Rows of invite links'),
  ('invite_share_links', 'row_uuid', '{user_id}', 'smart_link_campaign', 'invite_share_link', null, null, 'user_id', 'belongs_to', true, false, 'Rows of invite share links'),
  ('invite_waitlist', 'id', '{id}', 'smart_link_campaign', 'invite_waitlist', null, null, null, 'belongs_to', true, false, 'Rows of invite waitlist'),
  ('inviter_corrections', 'id', '{id}', 'smart_link_campaign', 'inviter_correction', null, null, null, 'belongs_to', true, false, 'Rows of inviter corrections'),
  ('inviter_rollups', 'row_uuid', '{user_id}', 'smart_link_campaign', 'inviter_rollup', null, null, null, 'belongs_to', true, false, 'Rows of inviter rollups'),
  ('invoice_lines', 'id', '{id}', 'financial_ledger_entry', 'invoice_line', null, null, null, 'belongs_to', true, false, 'Rows of invoice lines'),
  ('invoices', 'id', '{id}', 'financial_ledger_entry', 'invoice', null, null, 'account_id', 'belongs_to', true, false, 'Rows of invoices'),
  ('job_contacts', 'row_uuid', '{job_id,user_id}', 'listing_offer_order', 'job_contact', null, null, 'user_id', 'belongs_to', true, false, 'Rows of job contacts'),
  ('job_posts', 'id', '{id}', 'listing_offer_order', 'job_post', 'kind', 'title', 'poster_id', 'posted_by', true, false, 'Rows of job posts'),
  ('job_reports', 'row_uuid', '{job_id,reporter}', 'listing_offer_order', 'job_report', null, null, 'reporter', 'belongs_to', true, false, 'Rows of job reports'),
  ('kill_switch_stepup', 'id', '{id}', 'document_artifact', 'kill_switch_stepup', null, null, null, 'belongs_to', true, false, 'Rows of kill switch stepup'),
  ('knowledge_chunks', 'id', '{id}', 'document_artifact', 'knowledge_chunk', null, null, null, 'belongs_to', true, false, 'Rows of knowledge chunks'),
  ('knowledge_docs', 'id', '{id}', 'document_artifact', 'knowledge_doc', null, 'title', null, 'belongs_to', true, false, 'Rows of knowledge docs'),
  ('knowledge_notebooks', 'id', '{id}', 'document_artifact', 'knowledge_notebook', null, 'title', 'owner_user_id', 'owned_by', true, false, 'Rows of knowledge notebooks'),
  ('knowledge_sources', 'id', '{id}', 'document_artifact', 'knowledge_source', 'kind', 'title', null, 'belongs_to', true, false, 'Rows of knowledge sources'),
  ('knowledge_vault_chunks', 'id', '{id}', 'document_artifact', 'knowledge_vault_chunk', null, null, null, 'belongs_to', true, false, 'Rows of knowledge vault chunks'),
  ('knowledge_watch_jobs', 'id', '{id}', 'document_artifact', 'knowledge_watch_job', null, null, 'owner_user_id', 'owned_by', true, false, 'Rows of knowledge watch jobs'),
  ('known_fact_sources', 'row_uuid', '{fact_id,source_id}', 'document_artifact', 'known_fact_source', null, null, null, 'belongs_to', true, true, 'Rows of known fact sources, made a node when first looked up or linked'),
  ('known_facts', 'id', '{id}', 'document_artifact', 'known_fact', null, null, null, 'belongs_to', true, true, 'Rows of known facts, made a node when first looked up or linked'),
  ('lane1_admin_claim_queue', 'id', '{id}', 'task_schedule_trip', 'lane1_admin_claim_queue', null, null, 'member_id', 'belongs_to', true, false, 'Rows of lane1 admin claim queue'),
  ('lane1_name_memory', 'id', '{id}', 'identity_genetic_record', 'lane1_name_memory', null, null, 'member_id', 'belongs_to', true, false, 'Rows of lane1 name memory'),
  ('lane1_outbox', 'id', '{id}', 'document_artifact', 'lane1_outbox', null, null, null, 'belongs_to', true, true, 'Rows of lane1 outbox, made a node when first looked up or linked'),
  ('lane2_cart_papers', 'id', '{id}', 'document_artifact', 'lane2_cart_paper', null, null, 'rider_id', 'belongs_to', true, false, 'Rows of lane2 cart papers'),
  ('lane2_checkins', 'id', '{id}', 'entry_run_result', 'lane2_checkin', null, null, 'producer_id', 'belongs_to', true, false, 'Rows of lane2 checkins'),
  ('lane2_claim_invites', 'id', '{id}', 'smart_link_campaign', 'lane2_claim_invite', 'kind', null, null, 'belongs_to', true, false, 'Rows of lane2 claim invites'),
  ('lane2_draws', 'id', '{id}', 'entry_run_result', 'lane2_draw', null, null, 'rider_id', 'belongs_to', true, false, 'Rows of lane2 draws'),
  ('lane2_earn_sim', 'id', '{id}', 'document_artifact', 'lane2_earn_sim', null, null, 'member_id', 'belongs_to', true, false, 'Rows of lane2 earn sim'),
  ('lane2_flyers', 'id', '{id}', 'document_artifact', 'lane2_flyer', null, null, 'producer_id', 'belongs_to', true, false, 'Rows of lane2 flyers'),
  ('lane2_match_holds', 'id', '{id}', 'identity_genetic_record', 'lane2_match_hold', null, null, 'member_id', 'belongs_to', true, false, 'Rows of lane2 match holds'),
  ('lane2_member_uploads', 'id', '{id}', 'document_artifact', 'lane2_member_upload', null, null, 'member_id', 'belongs_to', true, false, 'Rows of lane2 member uploads'),
  ('lane2_money_once', 'id', '{id}', 'financial_ledger_entry', 'lane2_money_once', null, null, null, 'belongs_to', true, false, 'Rows of lane2 money once'),
  ('lane2_name_memory', 'id', '{id}', 'identity_genetic_record', 'lane2_name_memory', null, null, null, 'belongs_to', true, false, 'Rows of lane2 name memory'),
  ('lane2_name_undo', 'id', '{id}', 'identity_genetic_record', 'lane2_name_undo', null, null, null, 'belongs_to', true, false, 'Rows of lane2 name undo'),
  ('lane2_nec_tracker', 'id', '{id}', 'entry_run_result', 'lane2_nec_tracker', null, null, 'rider_id', 'belongs_to', true, false, 'Rows of lane2 nec tracker'),
  ('lane2_outbox', 'id', '{id}', 'document_artifact', 'lane2_outbox', null, null, 'rider_id', 'belongs_to', true, true, 'Rows of lane2 outbox, made a node when first looked up or linked'),
  ('lane2_packets', 'id', '{id}', 'document_artifact', 'lane2_packet', null, null, 'rider_id', 'belongs_to', true, false, 'Rows of lane2 packets'),
  ('lane2_payouts', 'id', '{id}', 'financial_ledger_entry', 'lane2_payout', null, null, 'rider_id', 'belongs_to', true, false, 'Rows of lane2 payouts'),
  ('lane2_post_cards', 'id', '{id}', 'post_media_content', 'lane2_post_card', null, null, 'member_id', 'belongs_to', true, false, 'Rows of lane2 post cards'),
  ('lane2_pro_clients', 'id', '{id}', 'document_artifact', 'lane2_pro_client', null, null, 'pro_id', 'belongs_to', true, false, 'Rows of lane2 pro clients'),
  ('lane2_result_verify', 'id', '{id}', 'entry_run_result', 'lane2_result_verify', null, null, 'member_id', 'belongs_to', true, false, 'Rows of lane2 result verify'),
  ('lane2_ride_logs', 'id', '{id}', 'task_schedule_trip', 'lane2_ride_log', null, null, 'rider_id', 'belongs_to', true, false, 'Rows of lane2 ride logs'),
  ('lane2_rules', 'id', '{id}', 'document_artifact', 'lane2_rule', null, 'label', null, 'belongs_to', true, false, 'Rows of lane2 rules'),
  ('lane2_run_clocks', 'id', '{id}', 'entry_run_result', 'lane2_run_clock', null, null, 'rider_id', 'belongs_to', true, false, 'Rows of lane2 run clocks'),
  ('lane2_run_dedupe', 'id', '{id}', 'entry_run_result', 'lane2_run_dedupe', null, null, null, 'belongs_to', true, false, 'Rows of lane2 run dedupe'),
  ('lane2_shows', 'id', '{id}', 'event_show', 'lane2_show', null, 'title', 'owner_id', 'owned_by', true, false, 'Rows of lane2 shows'),
  ('lane2_timing_hooks', 'id', '{id}', 'document_artifact', 'lane2_timing_hook', null, null, 'producer_id', 'belongs_to', true, false, 'Rows of lane2 timing hooks'),
  ('lane2_trail_rides', 'id', '{id}', 'task_schedule_trip', 'lane2_trail_ride', null, null, 'rider_id', 'belongs_to', true, false, 'Rows of lane2 trail rides'),
  ('lane2_unclaimed_producers', 'id', '{id}', 'document_artifact', 'lane2_unclaimed_producer', null, 'label', null, 'belongs_to', true, false, 'Rows of lane2 unclaimed producers'),
  ('lane3_app_homes', 'id', '{id}', 'document_artifact', 'lane3_app_home', null, null, null, 'belongs_to', true, false, 'Rows of lane3 app homes'),
  ('lane3_cascade_events', 'id', '{id}', 'document_artifact', 'lane3_cascade_event', null, null, 'owner_id', 'owned_by', true, false, 'Rows of lane3 cascade events'),
  ('lane3_cascade_log', 'id', '{id}', 'document_artifact', 'lane3_cascade_log', null, null, 'owner_id', 'owned_by', true, false, 'Rows of lane3 cascade log'),
  ('lane3_circle_members', 'id', '{id}', 'team_role', 'lane3_circle_member', null, null, 'owner_id', 'owned_by', true, false, 'Rows of lane3 circle members'),
  ('lane3_circles', 'id', '{id}', 'herd_or_lot', 'lane3_circle', null, 'label', null, 'belongs_to', true, false, 'Rows of lane3 circles'),
  ('lane3_raw_intake', 'id', '{id}', 'document_artifact', 'lane3_raw_intake', null, null, 'owner_id', 'owned_by', true, false, 'Rows of lane3 raw intake'),
  ('lane4_outbox', 'id', '{id}', 'document_artifact', 'lane4_outbox', 'kind', null, null, 'belongs_to', true, true, 'Rows of lane4 outbox, made a node when first looked up or linked'),
  ('learn_affiliate_earnings', 'id', '{id}', 'financial_ledger_entry', 'learn_affiliate_earning', null, null, null, 'belongs_to', true, false, 'Rows of learn affiliate earnings'),
  ('learn_creator_plans', 'row_uuid', '{creator_id}', 'task_schedule_trip', 'learn_creator_plan', null, null, null, 'belongs_to', true, false, 'Rows of learn creator plans'),
  ('learn_lessons', 'id', '{id}', 'document_artifact', 'learn_lesson', null, 'title', null, 'belongs_to', true, false, 'Rows of learn lessons'),
  ('learn_memberships', 'id', '{id}', 'document_artifact', 'learn_membership', null, null, 'member_id', 'belongs_to', true, false, 'Rows of learn memberships'),
  ('learn_patterns', 'id', '{id}', 'document_artifact', 'learn_pattern', null, 'title', null, 'belongs_to', true, false, 'Rows of learn patterns'),
  ('learn_prices', 'row_uuid', '{item_kind,item_id}', 'financial_ledger_entry', 'learn_price', null, null, null, 'belongs_to', true, false, 'Rows of learn prices'),
  ('learn_progress', 'row_uuid', '{user_id,lesson_id}', 'task_schedule_trip', 'learn_progress', null, null, 'user_id', 'belongs_to', true, false, 'Rows of learn progress'),
  ('learn_purchases', 'id', '{id}', 'document_artifact', 'learn_purchase', null, null, 'buyer_id', 'belongs_to', true, false, 'Rows of learn purchases'),
  ('learn_quiz_attempts', 'id', '{id}', 'document_artifact', 'learn_quiz_attempt', null, null, 'user_id', 'belongs_to', true, false, 'Rows of learn quiz attempts'),
  ('learn_quiz_questions', 'id', '{id}', 'document_artifact', 'learn_quiz_question', null, null, null, 'belongs_to', true, false, 'Rows of learn quiz questions'),
  ('learn_quizzes', 'id', '{id}', 'document_artifact', 'learn_quizze', 'kind', 'title', null, 'belongs_to', true, false, 'Rows of learn quizzes'),
  ('learn_videos', 'id', '{id}', 'post_media_content', 'learn_video', null, 'title', null, 'belongs_to', true, false, 'Rows of learn videos'),
  ('learn_voice_notes', 'id', '{id}', 'post_media_content', 'learn_voice_note', null, 'title', null, 'belongs_to', true, false, 'Rows of learn voice notes'),
  ('ledger_entries', 'id', '{id}', 'financial_ledger_entry', 'ledger_entry', null, null, null, 'belongs_to', true, false, 'Rows of ledger entries'),
  ('legal_requests', 'id', '{id}', 'contract_legal_waiver', 'legal_request', 'kind', null, null, 'belongs_to', true, false, 'Rows of legal requests'),
  ('lent_card_shares', 'id', '{id}', 'team_role', 'lent_card_share', null, null, 'owner_id', 'owned_by', true, false, 'Rows of lent card shares'),
  ('listing_alerts', 'id', '{id}', 'listing_offer_order', 'listing_alert', null, 'label', 'owner_id', 'owned_by', true, false, 'Rows of listing alerts'),
  ('listing_feature_orders', 'id', '{id}', 'listing_offer_order', 'listing_feature_order', null, null, 'buyer_id', 'belongs_to', true, false, 'Rows of listing feature orders'),
  ('listing_inquiries', 'id', '{id}', 'listing_offer_order', 'listing_inquiry', 'kind', null, 'buyer_id', 'belongs_to', true, false, 'Rows of listing inquiries'),
  ('listing_saves', 'row_uuid', '{user_id,listing_id}', 'listing_offer_order', 'listing_save', null, null, 'user_id', 'belongs_to', true, false, 'Rows of listing saves'),
  ('management_areas', 'row_uuid', '{code}', 'document_artifact', 'management_area', null, 'name', null, 'belongs_to', true, false, 'Rows of management areas'),
  ('match_candidates', 'id', '{id}', 'identity_genetic_record', 'match_candidate', null, null, null, 'belongs_to', true, false, 'Rows of match candidates'),
  ('match_coverage_register', 'id', '{id}', 'identity_genetic_record', 'match_coverage_register', null, null, null, 'belongs_to', true, false, 'Rows of match coverage register'),
  ('match_review_queue', 'id', '{id}', 'identity_genetic_record', 'match_review_queue', null, null, null, 'belongs_to', true, false, 'Rows of match review queue'),
  ('match_undo_log', 'id', '{id}', 'identity_genetic_record', 'match_undo_log', null, null, null, 'belongs_to', true, false, 'Rows of match undo log'),
  ('medication_plans', 'id', '{id}', 'health_compliance_cert', 'medication_plan', null, null, null, 'belongs_to', true, false, 'Rows of medication plans'),
  ('meet_choices', 'row_uuid', '{chooser,target}', 'document_artifact', 'meet_choice', null, null, 'chooser', 'belongs_to', true, false, 'Rows of meet choices'),
  ('meet_profiles', 'row_uuid', '{user_id}', 'document_artifact', 'meet_profile', null, null, 'user_id', 'belongs_to', true, false, 'Rows of meet profiles'),
  ('member_match_suggestions', 'id', '{id}', 'identity_genetic_record', 'member_match_suggestion', null, null, 'member_id', 'belongs_to', true, false, 'Rows of member match suggestions'),
  ('member_settings', 'row_uuid', '{user_id}', 'document_artifact', 'member_setting', null, null, 'user_id', 'belongs_to', true, false, 'Rows of member settings'),
  ('mutes', 'row_uuid', '{muter,target_kind,target_id}', 'crm_subscription_consent', 'mute', null, null, 'muter', 'belongs_to', true, false, 'Rows of mutes'),
  ('news_follows', 'row_uuid', '{user_id,kind,target}', 'crm_subscription_consent', 'news_follow', 'kind', null, 'user_id', 'belongs_to', true, false, 'Rows of news follows'),
  ('news_items', 'id', '{id}', 'post_media_content', 'news_item', null, 'title', null, 'belongs_to', true, false, 'Rows of news items'),
  ('news_sources', 'id', '{id}', 'post_media_content', 'news_source', 'kind', 'name', null, 'belongs_to', true, false, 'Rows of news sources'),
  ('notification_prefs', 'row_uuid', '{user_id,category}', 'crm_subscription_consent', 'notification_pref', null, null, 'user_id', 'belongs_to', true, false, 'Rows of notification prefs'),
  ('notifications', 'id', '{id}', 'document_artifact', 'notification', 'kind', 'title', null, 'belongs_to', true, true, 'Rows of notifications, made a node when first looked up or linked'),
  ('offer_bookings', 'id', '{id}', 'listing_offer_order', 'offer_booking', null, null, 'booker_id', 'belongs_to', true, false, 'Rows of offer bookings'),
  ('office_ledger', 'id', '{id}', 'financial_ledger_entry', 'office_ledger', 'kind', null, null, 'belongs_to', true, false, 'Rows of office ledger'),
  ('open_ag_circles', 'id', '{id}', 'herd_or_lot', 'open_ag_circle', null, null, 'owner_user_id', 'owned_by', true, false, 'Rows of open ag circles'),
  ('open_ag_tools', 'id', '{id}', 'document_artifact', 'open_ag_tool', null, null, null, 'belongs_to', true, false, 'Rows of open ag tools'),
  ('open_ag_web_finds', 'id', '{id}', 'document_artifact', 'open_ag_web_find', null, null, 'owner_user_id', 'owned_by', true, false, 'Rows of open ag web finds'),
  ('org_members', 'row_uuid', '{profile_id,user_id}', 'team_role', 'org_member', null, null, 'user_id', 'belongs_to', true, false, 'Rows of org members'),
  ('outbound_events', 'id', '{id}', 'document_artifact', 'outbound_event', 'kind', null, null, 'belongs_to', true, true, 'Rows of outbound events, made a node when first looked up or linked'),
  ('outbreak_alerts', 'id', '{id}', 'document_artifact', 'outbreak_alert', null, 'title', null, 'belongs_to', true, false, 'Rows of outbreak alerts'),
  ('owner_of_record', 'id', '{id}', 'identity_genetic_record', 'owner_of_record', null, null, null, 'belongs_to', true, false, 'Rows of owner of record'),
  ('ownership_change_lines', 'row_uuid', '{change_id,party_user_id}', 'contract_legal_waiver', 'ownership_change_line', null, null, 'party_user_id', 'belongs_to', true, false, 'Rows of ownership change lines'),
  ('ownership_changes', 'id', '{id}', 'contract_legal_waiver', 'ownership_change', 'kind', null, 'created_by', 'created_by', true, false, 'Rows of ownership changes'),
  ('page_claims', 'id', '{id}', 'document_artifact', 'page_claim', null, null, 'claimant', 'belongs_to', true, false, 'Rows of page claims'),
  ('page_revisions', 'row_uuid', '{id}', 'document_artifact', 'page_revision', null, null, null, 'belongs_to', true, false, 'Rows of page revisions'),
  ('paper_field_maps', 'id', '{id}', 'document_artifact', 'paper_field_map', null, null, null, 'belongs_to', true, false, 'Rows of paper field maps'),
  ('papertrail_csv_maps', 'id', '{id}', 'document_artifact', 'papertrail_csv_map', null, null, 'owner_id', 'owned_by', true, false, 'Rows of papertrail csv maps'),
  ('papertrail_formats', 'id', '{id}', 'document_artifact', 'papertrail_format', null, 'label', null, 'belongs_to', true, false, 'Rows of papertrail formats'),
  ('papertrail_media_jobs', 'id', '{id}', 'document_artifact', 'papertrail_media_job', null, null, 'owner_id', 'owned_by', true, false, 'Rows of papertrail media jobs'),
  ('papertrail_second_checks', 'id', '{id}', 'document_artifact', 'papertrail_second_check', null, null, 'owner_id', 'owned_by', true, false, 'Rows of papertrail second checks'),
  ('papertrail_upload_fields', 'id', '{id}', 'document_artifact', 'papertrail_upload_field', null, null, 'owner_id', 'owned_by', true, false, 'Rows of papertrail upload fields'),
  ('pay_accounts', 'id', '{id}', 'financial_ledger_entry', 'pay_account', 'kind', null, 'owner_id', 'owned_by', true, false, 'Rows of pay accounts'),
  ('pay_intents', 'id', '{id}', 'financial_ledger_entry', 'pay_intent', 'kind', null, 'owner_id', 'owned_by', true, false, 'Rows of pay intents'),
  ('payout_screens', 'id', '{id}', 'financial_ledger_entry', 'payout_screen', null, null, 'owner_id', 'owned_by', true, false, 'Rows of payout screens'),
  ('payout_signatures', 'id', '{id}', 'financial_ledger_entry', 'payout_signature', null, null, null, 'belongs_to', true, false, 'Rows of payout signatures'),
  ('pedigree_notes', 'id', '{id}', 'identity_genetic_record', 'pedigree_note', null, null, 'author_id', 'created_by', true, false, 'Rows of pedigree notes'),
  ('people_history', 'row_uuid', '{id}', 'identity_genetic_record', 'people_history', null, null, null, 'belongs_to', true, false, 'Rows of people history'),
  ('phone_countries', 'row_uuid', '{code}', 'crm_subscription_consent', 'phone_country', null, 'name', null, 'belongs_to', true, false, 'Rows of phone countries'),
  ('place_assignments', 'id', '{id}', 'place_venue', 'place_assignment', null, null, null, 'belongs_to', true, false, 'Rows of place assignments'),
  ('plan_features', 'row_uuid', '{plan_slug,feature_key}', 'task_schedule_trip', 'plan_feature', null, null, null, 'belongs_to', true, false, 'Rows of plan features'),
  ('plan_grants', 'row_uuid', '{user_id}', 'financial_ledger_entry', 'plan_grant', null, null, null, 'belongs_to', true, false, 'Rows of plan grants'),
  ('plan_limits', 'row_uuid', '{plan_code}', 'task_schedule_trip', 'plan_limit', null, 'label', null, 'belongs_to', true, false, 'Rows of plan limits'),
  ('plan_quotas', 'id', '{id}', 'task_schedule_trip', 'plan_quota', null, null, null, 'belongs_to', true, false, 'Rows of plan quotas'),
  ('planned_crosses', 'id', '{id}', 'breeding_event', 'planned_crosse', null, 'label', 'owner_id', 'owned_by', true, false, 'Rows of planned crosses'),
  ('plans', 'row_uuid', '{slug}', 'task_schedule_trip', 'plan', null, 'name', null, 'belongs_to', true, false, 'Rows of plans'),
  ('playbook_steps', 'id', '{id}', 'document_artifact', 'playbook_step', null, 'name', null, 'belongs_to', true, false, 'Rows of playbook steps'),
  ('playbooks', 'id', '{playbook_id}', 'document_artifact', 'playbook', null, null, null, 'belongs_to', true, false, 'Rows of playbooks'),
  ('post_comments', 'id', '{id}', 'post_media_content', 'post_comment', null, null, 'author', 'posted_by', true, false, 'Rows of post comments'),
  ('post_reactions', 'row_uuid', '{post_id,user_id}', 'post_media_content', 'post_reaction', 'kind', null, 'user_id', 'belongs_to', true, false, 'Rows of post reactions'),
  ('post_tags', 'row_uuid', '{post_id,tag_kind,tag_id}', 'post_media_content', 'post_tag', null, null, null, 'belongs_to', true, false, 'Rows of post tags'),
  ('price_changes', 'id', '{id}', 'financial_ledger_entry', 'price_change', null, null, null, 'belongs_to', true, false, 'Rows of price changes'),
  ('proactive_greetings', 'id', '{id}', 'post_media_content', 'proactive_greeting', null, null, 'user_id', 'belongs_to', true, false, 'Rows of proactive greetings'),
  ('proactive_nudges', 'id', '{id}', 'post_media_content', 'proactive_nudge', null, null, 'user_id', 'belongs_to', true, false, 'Rows of proactive nudges'),
  ('proactive_opt_in', 'id', '{id}', 'crm_subscription_consent', 'proactive_opt_in', null, null, 'user_id', 'belongs_to', true, false, 'Rows of proactive opt in'),
  ('proactive_triggers', 'id', '{id}', 'document_artifact', 'proactive_trigger', null, 'label', null, 'belongs_to', true, false, 'Rows of proactive triggers'),
  ('profile_claim_binds', 'id', '{id}', 'document_artifact', 'profile_claim_bind', null, null, 'member_id', 'belongs_to', true, false, 'Rows of profile claim binds'),
  ('program_deadlines', 'id', '{id}', 'document_artifact', 'program_deadline', null, 'label', null, 'belongs_to', true, false, 'Rows of program deadlines'),
  ('program_enrollments', 'id', '{id}', 'document_artifact', 'program_enrollment', null, null, null, 'belongs_to', true, false, 'Rows of program enrollments'),
  ('prompts', 'row_uuid', '{id}', 'document_artifact', 'prompt', null, null, null, 'belongs_to', true, false, 'Rows of prompts'),
  ('proof_runs', 'id', '{id}', 'document_artifact', 'proof_run', null, null, null, 'belongs_to', true, false, 'Rows of proof runs'),
  ('proof_steps', 'id', '{id}', 'document_artifact', 'proof_step', null, null, null, 'belongs_to', true, false, 'Rows of proof steps'),
  ('provider_horses', 'row_uuid', '{provider_id,animal_id}', 'document_artifact', 'provider_horse', null, null, null, 'belongs_to', true, false, 'Rows of provider horses'),
  ('public_api_conversations', 'id', '{id}', 'document_artifact', 'public_api_conversation', null, 'title', 'owner_user_id', 'owned_by', true, false, 'Rows of public api conversations'),
  ('public_api_keys', 'id', '{id}', 'document_artifact', 'public_api_key', null, 'label', 'owner_user_id', 'owned_by', true, false, 'Rows of public api keys'),
  ('public_api_messages', 'id', '{id}', 'document_artifact', 'public_api_message', null, null, 'owner_user_id', 'owned_by', true, false, 'Rows of public api messages'),
  ('public_api_meter', 'id', '{id}', 'document_artifact', 'public_api_meter', null, null, 'owner_user_id', 'owned_by', true, true, 'Rows of public api meter, made a node when first looked up or linked'),
  ('push_prompt_log', 'id', '{id}', 'document_artifact', 'push_prompt_log', null, null, 'member_id', 'belongs_to', true, true, 'Rows of push prompt log, made a node when first looked up or linked'),
  ('race_cards', 'id', '{id}', 'event_show', 'race_card', null, null, null, 'belongs_to', true, false, 'Rows of race cards'),
  ('race_entries', 'id', '{id}', 'entry_run_result', 'race_entry', null, null, null, 'belongs_to', true, false, 'Rows of race entries'),
  ('race_picks', 'id', '{id}', 'entry_run_result', 'race_pick', null, null, null, 'belongs_to', true, false, 'Rows of race picks'),
  ('racing_partners', 'id', '{id}', 'document_artifact', 'racing_partner', null, 'name', null, 'belongs_to', true, false, 'Rows of racing partners'),
  ('racing_partnerships', 'row_uuid', '{animal_id}', 'organization', 'racing_partnership', null, 'name', null, 'belongs_to', true, false, 'Rows of racing partnerships'),
  ('ranchsky_notes', 'id', '{id}', 'document_artifact', 'ranchsky_note', null, null, 'owner_id', 'owned_by', true, false, 'Rows of ranchsky notes'),
  ('ranchwatch_alerts', 'id', '{id}', 'document_artifact', 'ranchwatch_alert', null, 'title', 'owner_id', 'owned_by', true, false, 'Rows of ranchwatch alerts'),
  ('rate_limit_rules', 'id', '{id}', 'document_artifact', 'rate_limit_rule', null, null, null, 'belongs_to', true, false, 'Rows of rate limit rules'),
  ('record_files', 'id', '{id}', 'document_artifact', 'record_file', null, null, 'owner_id', 'owned_by', true, false, 'Rows of record files'),
  ('record_links', 'id', '{id}', 'document_artifact', 'record_link', null, null, 'owner_id', 'owned_by', true, false, 'Rows of record links'),
  ('record_reputation', 'row_uuid', '{user_id}', 'document_artifact', 'record_reputation', null, null, 'user_id', 'belongs_to', true, false, 'Rows of record reputation'),
  ('record_types', 'row_uuid', '{code}', 'document_artifact', 'record_type', null, 'label', null, 'belongs_to', true, false, 'Rows of record types'),
  ('record_votes', 'row_uuid', '{fix_id,voter}', 'document_artifact', 'record_vote', null, null, 'voter', 'belongs_to', true, false, 'Rows of record votes'),
  ('refresh_rules', 'row_uuid', '{refresh_class}', 'document_artifact', 'refresh_rule', null, null, null, 'belongs_to', true, false, 'Rows of refresh rules'),
  ('refunds', 'id', '{id}', 'financial_ledger_entry', 'refund', 'kind', null, 'account_id', 'belongs_to', true, false, 'Rows of refunds'),
  ('registry_claims', 'id', '{id}', 'identity_genetic_record', 'registry_claim', 'kind', null, 'claimant', 'belongs_to', true, false, 'Rows of registry claims'),
  ('registry_links', 'id', '{id}', 'identity_genetic_record', 'registry_link', 'kind', null, 'user_id', 'belongs_to', true, false, 'Rows of registry links'),
  ('rehoming_enquiries', 'id', '{id}', 'listing_offer_order', 'rehoming_enquiry', null, null, 'sender_id', 'belongs_to', true, false, 'Rows of rehoming enquiries'),
  ('rehoming_listings', 'id', '{id}', 'listing_offer_order', 'rehoming_listing', 'kind', null, 'owner_id', 'owned_by', true, false, 'Rows of rehoming listings'),
  ('report_actions', 'id', '{id}', 'document_artifact', 'report_action', null, null, null, 'belongs_to', true, false, 'Rows of report actions'),
  ('report_formats', 'id', '{id}', 'document_artifact', 'report_format', null, 'label', null, 'belongs_to', true, false, 'Rows of report formats'),
  ('reports', 'id', '{id}', 'document_artifact', 'report', null, null, 'reporter', 'belongs_to', true, false, 'Rows of reports'),
  ('research_jobs', 'id', '{id}', 'document_artifact', 'research_job', null, null, null, 'belongs_to', true, false, 'Rows of research jobs'),
  ('research_log', 'row_uuid', '{id}', 'document_artifact', 'research_log', 'kind', null, null, 'belongs_to', true, true, 'Rows of research log, made a node when first looked up or linked'),
  ('result_column_maps', 'id', '{id}', 'entry_run_result', 'result_column_map', null, 'name', 'owner_id', 'owned_by', true, false, 'Rows of result column maps'),
  ('result_conflict_flags', 'id', '{id}', 'entry_run_result', 'result_conflict_flag', null, null, null, 'belongs_to', true, false, 'Rows of result conflict flags'),
  ('result_money_fingerprints', 'id', '{id}', 'financial_ledger_entry', 'result_money_fingerprint', null, null, null, 'belongs_to', true, false, 'Rows of result money fingerprints'),
  ('result_payouts', 'id', '{id}', 'financial_ledger_entry', 'result_payout', null, null, null, 'belongs_to', true, false, 'Rows of result payouts'),
  ('result_upload_rows', 'id', '{id}', 'entry_run_result', 'result_upload_row', null, null, null, 'belongs_to', true, false, 'Rows of result upload rows'),
  ('result_uploads', 'id', '{id}', 'entry_run_result', 'result_upload', null, null, 'uploaded_by', 'uploaded_by', true, false, 'Rows of result uploads'),
  ('rider_claims', 'id', '{id}', 'task_schedule_trip', 'rider_claim', null, null, 'claimer', 'belongs_to', true, false, 'Rows of rider claims'),
  ('rider_goals', 'id', '{id}', 'task_schedule_trip', 'rider_goal', 'kind', 'title', 'user_id', 'belongs_to', true, false, 'Rows of rider goals'),
  ('roadmap_change_requests', 'id', '{id}', 'task_schedule_trip', 'roadmap_change_request', null, null, null, 'belongs_to', true, false, 'Rows of roadmap change requests'),
  ('roadmap_items', 'id', '{id}', 'task_schedule_trip', 'roadmap_item', 'kind', 'title', null, 'belongs_to', true, false, 'Rows of roadmap items'),
  ('role_capabilities', 'id', '{id}', 'team_role', 'role_capability', null, null, null, 'belongs_to', true, false, 'Rows of role capabilities'),
  ('roles', 'id', '{id}', 'team_role', 'role', null, 'label', null, 'belongs_to', true, false, 'Rows of roles'),
  ('rulebook_changes', 'id', '{id}', 'document_artifact', 'rulebook_change', 'kind', null, null, 'belongs_to', true, false, 'Rows of rulebook changes'),
  ('rulebook_links', 'id', '{id}', 'document_artifact', 'rulebook_link', null, null, null, 'belongs_to', true, false, 'Rows of rulebook links'),
  ('rulebook_orgs', 'id', '{id}', 'organization', 'rulebook_org', 'kind', 'name', null, 'belongs_to', true, false, 'Rows of rulebook orgs'),
  ('rulebook_programs', 'id', '{id}', 'document_artifact', 'rulebook_program', 'kind', 'name', null, 'belongs_to', true, false, 'Rows of rulebook programs'),
  ('rulebook_rules', 'id', '{id}', 'document_artifact', 'rulebook_rule', null, 'title', null, 'belongs_to', true, false, 'Rows of rulebook rules'),
  ('rulebook_settings', 'id', '{id}', 'document_artifact', 'rulebook_setting', null, null, null, 'belongs_to', true, false, 'Rows of rulebook settings'),
  ('rulebook_watch_pages', 'id', '{id}', 'document_artifact', 'rulebook_watch_page', null, null, null, 'belongs_to', true, false, 'Rows of rulebook watch pages'),
  ('safehaven_cases', 'id', '{id}', 'document_artifact', 'safehaven_case', null, 'title', 'owner_id', 'owned_by', true, false, 'Rows of safehaven cases'),
  ('safety_guardian_controls', 'id', '{id}', 'document_artifact', 'safety_guardian_control', null, null, 'guardian_id', 'belongs_to', true, false, 'Rows of safety guardian controls'),
  ('sale_events', 'row_uuid', '{id}', 'financial_ledger_entry', 'sale_event', 'kind', null, null, 'belongs_to', true, false, 'Rows of sale events'),
  ('sale_notes', 'id', '{id}', 'financial_ledger_entry', 'sale_note', null, null, 'owner_id', 'owned_by', true, false, 'Rows of sale notes'),
  ('sale_results', 'id', '{id}', 'financial_ledger_entry', 'sale_result', null, null, null, 'belongs_to', true, false, 'Rows of sale results'),
  ('sales_leads', 'id', '{id}', 'listing_offer_order', 'sales_lead', null, null, null, 'belongs_to', true, false, 'Rows of sales leads'),
  ('saved_alerts', 'id', '{id}', 'document_artifact', 'saved_alert', null, null, 'owner_id', 'owned_by', true, false, 'Rows of saved alerts'),
  ('saved_patterns', 'id', '{id}', 'document_artifact', 'saved_pattern', null, 'title', 'owner_id', 'owned_by', true, false, 'Rows of saved patterns'),
  ('self_referral_guards', 'id', '{id}', 'document_artifact', 'self_referral_guard', null, null, 'member_id', 'belongs_to', true, false, 'Rows of self referral guards'),
  ('seller_reviews', 'id', '{id}', 'listing_offer_order', 'seller_review', null, null, null, 'belongs_to', true, false, 'Rows of seller reviews'),
  ('service_requests', 'id', '{id}', 'task_schedule_trip', 'service_request', 'kind', null, 'user_id', 'belongs_to', true, false, 'Rows of service requests'),
  ('setting_definitions', 'id', '{id}', 'document_artifact', 'setting_definition', null, 'label', null, 'belongs_to', true, false, 'Rows of setting definitions'),
  ('settings_snapshots', 'id', '{id}', 'document_artifact', 'settings_snapshot', null, null, null, 'belongs_to', true, false, 'Rows of settings snapshots'),
  ('setup_answers', 'row_uuid', '{user_id,question_id}', 'document_artifact', 'setup_answer', null, null, 'user_id', 'belongs_to', true, false, 'Rows of setup answers'),
  ('setup_lists', 'row_uuid', '{name}', 'document_artifact', 'setup_list', null, 'name', null, 'belongs_to', true, false, 'Rows of setup lists'),
  ('setup_progress', 'row_uuid', '{user_id}', 'document_artifact', 'setup_progress', null, null, 'user_id', 'belongs_to', true, false, 'Rows of setup progress'),
  ('setup_questions', 'row_uuid', '{id}', 'document_artifact', 'setup_question', null, null, null, 'belongs_to', true, false, 'Rows of setup questions'),
  ('share_links', 'id', '{id}', 'smart_link_campaign', 'share_link', 'kind', null, 'created_by', 'created_by', true, false, 'Rows of share links'),
  ('show_day_plans', 'id', '{id}', 'event_show', 'show_day_plan', null, null, 'owner_id', 'owned_by', true, false, 'Rows of show day plans'),
  ('show_office_timer_hooks', 'id', '{id}', 'event_show', 'show_office_timer_hook', null, null, null, 'belongs_to', true, false, 'Rows of show office timer hooks'),
  ('slo_rules', 'id', '{id}', 'document_artifact', 'slo_rule', null, 'label', null, 'belongs_to', true, false, 'Rows of slo rules'),
  ('smart_links', 'id', '{id}', 'smart_link_campaign', 'smart_link', null, null, null, 'belongs_to', true, false, 'Rows of smart links'),
  ('sponsors', 'id', '{id}', 'organization', 'sponsor', null, 'name', null, 'belongs_to', true, false, 'Rows of sponsors'),
  ('sport_result_upload_log', 'row_uuid', '{id}', 'entry_run_result', 'sport_result_upload_log', null, null, null, 'belongs_to', true, true, 'Rows of sport result upload log, made a node when first looked up or linked'),
  ('sport_result_uploads', 'id', '{id}', 'entry_run_result', 'sport_result_upload', null, null, 'submitted_by', 'belongs_to', true, false, 'Rows of sport result uploads'),
  ('stablebook_dna_orders', 'id', '{id}', 'health_compliance_cert', 'stablebook_dna_order', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stablebook dna orders'),
  ('stablebook_dna_prices', 'id', '{id}', 'health_compliance_cert', 'stablebook_dna_price', null, null, null, 'belongs_to', true, false, 'Rows of stablebook dna prices'),
  ('stablebook_owner_history', 'id', '{id}', 'document_artifact', 'stablebook_owner_history', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stablebook owner history'),
  ('stablebook_profiles', 'id', '{id}', 'animal', 'stablebook_profile', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stablebook profiles'),
  ('stablebook_share_rows', 'id', '{id}', 'document_artifact', 'stablebook_share_row', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stablebook share rows'),
  ('stablecover_policies', 'id', '{id}', 'contract_legal_waiver', 'stablecover_policy', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stablecover policies'),
  ('stall_bookings', 'id', '{id}', 'event_show', 'stall_booking', 'kind', null, 'owner_id', 'owned_by', true, false, 'Rows of stall bookings'),
  ('stallion_details', 'row_uuid', '{animal_id}', 'animal', 'stallion_detail', null, null, null, 'belongs_to', true, false, 'Rows of stallion details'),
  ('stallion_semen_log', 'id', '{id}', 'breeding_event', 'stallion_semen_log', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stallion semen log'),
  ('stallionrow_breedings', 'id', '{id}', 'breeding_event', 'stallionrow_breeding', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stallionrow breedings'),
  ('stallionrow_public_pages', 'id', '{id}', 'document_artifact', 'stallionrow_public_page', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stallionrow public pages'),
  ('stallionrow_tanks', 'id', '{id}', 'breeding_event', 'stallionrow_tank', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stallionrow tanks'),
  ('standings', 'id', '{id}', 'entry_run_result', 'standing', null, null, null, 'belongs_to', true, false, 'Rows of standings'),
  ('starter_ask_requirements', 'id', '{id}', 'document_artifact', 'starter_ask_requirement', null, null, null, 'belongs_to', true, false, 'Rows of starter ask requirements'),
  ('starter_asks', 'id', '{id}', 'document_artifact', 'starter_ask', null, null, null, 'belongs_to', true, false, 'Rows of starter asks'),
  ('stock_animals', 'id', '{id}', 'animal', 'stock_animal', 'kind', null, 'owner_id', 'owned_by', true, false, 'Rows of stock animals'),
  ('stock_health_notes', 'id', '{id}', 'health_compliance_cert', 'stock_health_note', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stock health notes'),
  ('stock_use_log', 'id', '{id}', 'document_artifact', 'stock_use_log', null, null, 'owner_id', 'owned_by', true, false, 'Rows of stock use log'),
  ('studio_channel_posts', 'id', '{id}', 'document_artifact', 'studio_channel_post', null, null, null, 'belongs_to', true, false, 'Rows of studio channel posts'),
  ('studio_controls', 'id', '{id}', 'document_artifact', 'studio_control', null, 'label', null, 'belongs_to', true, false, 'Rows of studio controls'),
  ('studio_discount_codes', 'id', '{id}', 'document_artifact', 'studio_discount_code', null, null, null, 'belongs_to', true, false, 'Rows of studio discount codes'),
  ('studio_promo_kits', 'id', '{id}', 'document_artifact', 'studio_promo_kit', null, null, null, 'belongs_to', true, false, 'Rows of studio promo kits'),
  ('subscriptions', 'id', '{id}', 'financial_ledger_entry', 'subscription', null, null, 'account_id', 'belongs_to', true, false, 'Rows of subscriptions'),
  ('support_messages', 'id', '{id}', 'post_media_content', 'support_message', null, null, null, 'belongs_to', true, false, 'Rows of support messages'),
  ('support_replies', 'id', '{id}', 'document_artifact', 'support_reply', null, 'title', null, 'belongs_to', true, false, 'Rows of support replies'),
  ('support_tickets', 'id', '{id}', 'task_schedule_trip', 'support_ticket', null, null, 'user_id', 'belongs_to', true, false, 'Rows of support tickets'),
  ('suppressions', 'id', '{id}', 'crm_subscription_consent', 'suppression', null, null, null, 'belongs_to', true, false, 'Rows of suppressions'),
  ('system_settings', 'row_uuid', '{key}', 'document_artifact', 'system_setting', null, 'label', null, 'belongs_to', true, false, 'Rows of system settings'),
  ('taxonomy_aliases', 'id', '{id}', 'identity_genetic_record', 'taxonomy_aliase', 'kind', null, null, 'belongs_to', true, false, 'Rows of taxonomy aliases'),
  ('team_join_requests', 'id', '{id}', 'team_role', 'team_join_request', null, null, 'user_id', 'belongs_to', true, false, 'Rows of team join requests'),
  ('team_seats', 'id', '{id}', 'team_role', 'team_seat', null, null, 'user_id', 'belongs_to', true, false, 'Rows of team seats'),
  ('three_way_jobs', 'id', '{id}', 'task_schedule_trip', 'three_way_job', null, null, null, 'belongs_to', true, false, 'Rows of three way jobs'),
  ('time_entries', 'id', '{id}', 'entry_run_result', 'time_entry', null, null, 'user_id', 'belongs_to', true, false, 'Rows of time entries'),
  ('townless_name_bucket', 'id', '{id}', 'identity_genetic_record', 'townless_name_bucket', null, null, null, 'belongs_to', true, false, 'Rows of townless name bucket'),
  ('tradingpost_leads', 'id', '{id}', 'listing_offer_order', 'tradingpost_lead', 'kind', null, 'owner_id', 'owned_by', true, false, 'Rows of tradingpost leads'),
  ('tradingpost_orders', 'id', '{id}', 'listing_offer_order', 'tradingpost_order', null, null, 'buyer_id', 'belongs_to', true, false, 'Rows of tradingpost orders'),
  ('training_plans', 'id', '{id}', 'task_schedule_trip', 'training_plan', null, 'title', 'user_id', 'belongs_to', true, false, 'Rows of training plans'),
  ('travel_stop_stays', 'id', '{id}', 'place_venue', 'travel_stop_stay', null, null, 'user_id', 'belongs_to', true, false, 'Rows of travel stop stays'),
  ('travel_stops', 'id', '{id}', 'place_venue', 'travel_stop', null, 'name', 'created_by', 'created_by', true, false, 'Rows of travel stops'),
  ('trust_levels', 'row_uuid', '{level}', 'team_role', 'trust_level', null, 'name', null, 'belongs_to', true, false, 'Rows of trust levels'),
  ('turnout_groups', 'id', '{id}', 'organization', 'turnout_group', null, 'name', null, 'belongs_to', true, false, 'Rows of turnout groups'),
  ('upload_fields', 'id', '{id}', 'document_artifact', 'upload_field', null, 'label', null, 'belongs_to', true, false, 'Rows of upload fields'),
  ('upload_links', 'id', '{id}', 'document_artifact', 'upload_link', null, null, null, 'belongs_to', true, false, 'Rows of upload links'),
  ('upload_log', 'row_uuid', '{id}', 'document_artifact', 'upload_log', null, null, null, 'belongs_to', true, true, 'Rows of upload log, made a node when first looked up or linked'),
  ('upload_shares', 'id', '{id}', 'document_artifact', 'upload_share', null, 'label', 'owner_id', 'owned_by', true, false, 'Rows of upload shares'),
  ('upload_tags', 'id', '{id}', 'document_artifact', 'upload_tag', null, 'label', null, 'belongs_to', true, false, 'Rows of upload tags'),
  ('user_ai_context', 'id', '{id}', 'document_artifact', 'user_ai_context', null, null, 'user_id', 'belongs_to', true, false, 'Rows of user ai context'),
  ('user_scope_roles', 'id', '{id}', 'team_role', 'user_scope_role', null, null, 'user_id', 'belongs_to', true, false, 'Rows of user scope roles'),
  ('user_shell_pins', 'id', '{id}', 'document_artifact', 'user_shell_pin', null, null, 'user_id', 'belongs_to', true, false, 'Rows of user shell pins'),
  ('venue_map_pins', 'id', '{id}', 'event_show', 'venue_map_pin', 'kind', 'label', null, 'belongs_to', true, false, 'Rows of venue map pins'),
  ('vetvault_access_grants', 'id', '{id}', 'health_compliance_cert', 'vetvault_access_grant', null, null, 'owner_id', 'owned_by', true, false, 'Rows of vetvault access grants'),
  ('vetvault_paid_toggles', 'id', '{id}', 'health_compliance_cert', 'vetvault_paid_toggle', null, null, 'owner_id', 'owned_by', true, false, 'Rows of vetvault paid toggles'),
  ('vetvault_records', 'id', '{id}', 'health_compliance_cert', 'vetvault_record', 'kind', 'title', 'owner_id', 'owned_by', true, false, 'Rows of vetvault records'),
  ('video_comments', 'id', '{id}', 'post_media_content', 'video_comment', null, null, null, 'belongs_to', true, false, 'Rows of video comments'),
  ('video_shares', 'id', '{id}', 'post_media_content', 'video_share', null, null, 'owner_id', 'owned_by', true, false, 'Rows of video shares'),
  ('view_as_sessions', 'id', '{id}', 'document_artifact', 'view_as_session', null, null, null, 'belongs_to', true, false, 'Rows of view as sessions'),
  ('visibility_defaults', 'row_uuid', '{key}', 'document_artifact', 'visibility_default', null, 'label', null, 'belongs_to', true, false, 'Rows of visibility defaults'),
  ('volunteer_shifts', 'id', '{id}', 'event_show', 'volunteer_shift', null, null, 'volunteer_id', 'belongs_to', true, false, 'Rows of volunteer shifts'),
  ('waiver_forms', 'id', '{id}', 'contract_legal_waiver', 'waiver_form', 'kind', 'title', null, 'belongs_to', true, false, 'Rows of waiver forms'),
  ('waiver_signatures', 'id', '{id}', 'contract_legal_waiver', 'waiver_signature', null, null, 'signer_user_id', 'belongs_to', true, false, 'Rows of waiver signatures'),
  ('watches', 'id', '{id}', 'crm_subscription_consent', 'watche', null, null, 'owner_id', 'owned_by', true, false, 'Rows of watches'),
  ('web_searches', 'id', '{id}', 'document_artifact', 'web_searche', null, null, null, 'belongs_to', true, true, 'Rows of web searches, made a node when first looked up or linked'),
  ('web_sources', 'id', '{id}', 'document_artifact', 'web_source', null, 'title', null, 'belongs_to', true, true, 'Rows of web sources, made a node when first looked up or linked'),
  ('webhook_events', 'id', '{id}', 'document_artifact', 'webhook_event', null, null, null, 'belongs_to', true, true, 'Rows of webhook events, made a node when first looked up or linked'),
  ('wiki_dirty', 'row_uuid', '{sk,sref}', 'document_artifact', 'wiki_dirty', null, null, null, 'belongs_to', true, true, 'Rows of wiki dirty, made a node when first looked up or linked'),
  ('wiki_merge_log', 'row_uuid', '{row_uuid}', 'document_artifact', 'wiki_merge_log', null, null, null, 'belongs_to', true, true, 'Rows of wiki merge log, made a node when first looked up or linked'),
  ('wiki_stats_cache', 'row_uuid', '{id}', 'document_artifact', 'wiki_stats_cache', null, null, null, 'belongs_to', true, true, 'Rows of wiki stats cache, made a node when first looked up or linked'),
  ('wiki_stats_delta', 'row_uuid', '{id}', 'document_artifact', 'wiki_stats_delta', null, null, null, 'belongs_to', true, true, 'Rows of wiki stats delta, made a node when first looked up or linked'),
  ('wiki_subject_index', 'row_uuid', '{sk,sref}', 'document_artifact', 'wiki_subject_index', 'kind', null, null, 'belongs_to', true, true, 'Rows of wiki subject index, made a node when first looked up or linked'),
  ('yallsify_questions', 'id', '{id}', 'document_artifact', 'yallsify_question', null, null, 'asker_id', 'belongs_to', true, false, 'Rows of yallsify questions'),
  ('yallsify_sites', 'id', '{id}', 'document_artifact', 'yallsify_site', null, 'title', 'owner_id', 'owned_by', true, false, 'Rows of yallsify sites');
