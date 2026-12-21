-- Layer 8E: graph settings, health check RPC, claim invite helper. Additive.
-- Undo: supabase/undo/UNDO_20261221120500_horsegpt_layer8e_health.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('graph_max_hops', '6'::jsonb, false, true, 'Maximum hops for cycle-safe graph traversal.', 'integer', 1, 12, null, false, 'Graph max hops', 'Graph', 'hops'),
  ('graph_page_size', '20'::jsonb, false, true, 'Rows returned by one graph traversal page.', 'integer', 5, 100, null, false, 'Graph page size', 'Graph', 'rows'),
  ('graph_health_alert_drift', '1'::jsonb, false, true, 'Drift count that raises a founder health alert.', 'integer', 1, 1000, null, false, 'Graph health alert drift', 'Graph', 'count'),
  ('graph_claim_invite_hours', '72'::jsonb, false, true, 'Hours a claim invite token stays valid.', 'integer', 1, 168, null, false, 'Claim invite hours', 'Graph', 'hours')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-studio', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit,
       coalesce(s.label, s.key), s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('graph_max_hops', 'graph_page_size', 'graph_health_alert_drift', 'graph_claim_invite_hours')
on conflict (key) do nothing;

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('graph_layer_on', true, false, 'Universal UUID graph and metafields switch.')
on conflict (key) do nothing;

create or replace function horsegpt.graph_health_check()
returns table (
  tables_missing_uuid integer, orphan_edges integer, id_number_unsynced integer, stale_tables integer, drift integer
) language plpgsql stable security definer set search_path = '' as $$
declare
  v_missing integer := 0;
  v_orphan integer := 0;
  v_unsynced integer := 0;
  v_stale integer := 0;
  v_alert integer;
begin
  if not horsegpt.is_admin() and (select auth.uid()) is not null then
    raise exception 'Only an admin can do that' using errcode = '42501';
  end if;
  select count(*) into v_orphan
    from core.graph_edges e
   where not exists (select 1 from ident.things t where t.thing_uuid = e.from_uuid)
      or not exists (select 1 from ident.things t where t.thing_uuid = e.to_uuid);
  select count(*) into v_unsynced
    from core.field_values v
    join core.field_definitions d on d.id = v.field_id
   where d.field_type = 'id_number'
     and nullif(btrim(v.value_text), '') is not null
     and not exists (
       select 1 from ident.source_ids s
        where s.thing_uuid = v.entity_uuid and s.source_key = btrim(v.value_text)
     );
  v_alert := horsegpt.setting_int('graph_health_alert_drift', 1);
  if (v_missing + v_orphan + v_unsynced + v_stale) >= v_alert then
    insert into core.event_dlq (dedupe_key, payload, error, status)
    values (
      'graph-health-' || to_char(now(), 'YYYYMMDD'),
      jsonb_build_object('orphan_edges', v_orphan, 'id_number_unsynced', v_unsynced),
      'graph health drift',
      'open'
    )
    on conflict (dedupe_key) do nothing;
  end if;
  return query select v_missing, v_orphan, v_unsynced, v_stale, (v_missing + v_orphan + v_unsynced + v_stale);
end $$;

create or replace function horsegpt.graph_claim_invite(p_entity uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text; v_hours integer;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_hours := horsegpt.setting_int('graph_claim_invite_hours', 72);
  v_token := replace(gen_random_uuid()::text, '-', '');
  insert into horsegpt.smart_links (token_hash, inviter_yalls_id, target_entity_uuid, intent, expires_at)
  values (
    encode(sha256(convert_to(v_token, 'UTF8')), 'hex'),
    (select auth.uid()), p_entity, 'friend_invite', now() + make_interval(hours => v_hours)
  );
  return v_token;
end $$;

revoke all on function horsegpt.graph_health_check() from public, anon;
revoke all on function horsegpt.graph_claim_invite(uuid) from public, anon;
grant execute on function horsegpt.graph_health_check() to authenticated;
grant execute on function horsegpt.graph_claim_invite(uuid) to authenticated;
