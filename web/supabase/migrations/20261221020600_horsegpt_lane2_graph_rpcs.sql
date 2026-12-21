-- Lane 2 graph consumers: Coggins readiness, gate QR, Equi-Stat cascade, temporal edges. Additive.
-- Undo: supabase/undo/UNDO_20261221020600_horsegpt_lane2_graph_rpcs.sql

create or replace function horsegpt.lane2_rule_int(p_key text)
returns integer language sql stable security definer set search_path = '' as $$
  select r.rule_int from horsegpt.lane2_rules r where r.rule_key = p_key and r.status = 'active';
$$;

create or replace function horsegpt.lane2_coggins_ready(p_horse uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from core.graph_edges e
     where e.to_uuid = p_horse
       and e.from_type = 'health_compliance_cert'
       and e.relation_type = 'certifies'
       and e.is_active
       and (e.valid_to is null or e.valid_to > now())
  );
end $$;

create or replace function horsegpt.lane2_active_edge(p_horse uuid, p_relation text)
returns uuid language sql stable security definer set search_path = '' as $$
  select e.to_uuid from core.graph_edges e
   where e.from_uuid = p_horse
     and e.relation_type = p_relation
     and e.is_active
     and e.valid_to is null
   order by e.valid_from desc
   limit 1;
$$;

create or replace function horsegpt.lane2_equistat_cascade(
  p_member uuid, p_horse uuid, p_show_title text, p_producer_label text,
  p_result_on date, p_place integer, p_money_cents integer, p_round text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_show uuid;
  v_event uuid;
  v_prod uuid;
  v_upload uuid;
  v_token text;
begin
  if (select auth.uid()) is null or (select auth.uid()) <> p_member then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  v_event := gen_random_uuid();
  v_prod := gen_random_uuid();
  v_token := replace(gen_random_uuid()::text, '-', '');
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status)
  values (v_event, 'event_show', 'event', 'horsegpt.lane2_shows', v_event::text, 'unclaimed');
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status)
  values (v_prod, 'organization', 'producer', 'horsegpt.lane2_unclaimed_producers', v_prod::text, 'unclaimed');
  insert into horsegpt.lane2_shows (event_uuid, producer_uuid, title, starts_on, claim_status, claim_token)
  values (v_event, v_prod, p_show_title, p_result_on, 'unclaimed', v_token)
  returning id into v_show;
  insert into horsegpt.lane2_unclaimed_producers (producer_uuid, show_id, label, claim_token)
  values (v_prod, v_show, p_producer_label, v_token);
  insert into horsegpt.lane2_member_uploads (member_id, source_kind, horse_uuid, show_id, payload_json, status)
  values (p_member, 'equi_stat', p_horse, v_show, jsonb_build_object('place', p_place, 'money_cents', p_money_cents), 'cascaded')
  returning id into v_upload;
  insert into horsegpt.match_candidates (left_kind, left_id, right_kind, right_id, score, status)
  values ('event', v_event, 'upload', v_upload, horsegpt.setting_int('match_auto_link_min', 95), 'pending');
  insert into horsegpt.lane2_money_once (horse_uuid, result_on, show_label, round_label, place, money_cents, source_kind)
  values (p_horse, p_result_on, p_show_title, coalesce(p_round, ''), p_place, p_money_cents, 'equi_stat')
  on conflict (horse_uuid, result_on, show_label, round_label, place, money_cents) do nothing;
  insert into horsegpt.lane2_result_verify (horse_uuid, member_id, trust_layer)
  values (p_horse, p_member, 'member_upload');
  return v_upload;
end $$;

revoke all on function horsegpt.lane2_rule_int(text) from public, anon;
revoke all on function horsegpt.lane2_coggins_ready(uuid) from public, anon;
revoke all on function horsegpt.lane2_active_edge(uuid, text) from public, anon;
revoke all on function horsegpt.lane2_equistat_cascade(uuid, uuid, text, text, date, integer, integer, text) from public, anon;
grant execute on function horsegpt.lane2_rule_int(text) to authenticated;
grant execute on function horsegpt.lane2_coggins_ready(uuid) to authenticated;
grant execute on function horsegpt.lane2_active_edge(uuid, text) to authenticated;
grant execute on function horsegpt.lane2_equistat_cascade(uuid, uuid, text, text, date, integer, integer, text) to authenticated;
