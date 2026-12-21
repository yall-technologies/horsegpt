-- Lane 5: graph pathways and ident registration helpers. Additive.
-- Undo: supabase/undo/UNDO_20261221034700_horsegpt_lane5_pathways.sql

insert into core.graph_pathways
  (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, description)
values
  ('knowledge_governs', 'knowledge-vaults', 'joined', 'document_artifact', 'events-entries', 'event_show', 'governs', true, 'Rulebook governs a show'),
  ('knowledge_fee', 'knowledge-vaults', 'joined', 'document_artifact', 'money', 'financial_ledger_entry', 'sets_fee_for', false, 'Rule sets a fee'),
  ('knowledge_applies', 'knowledge-vaults', 'joined', 'document_artifact', 'my-horses', 'animal', 'applies_to', false, 'Rule applies to a horse'),
  ('knowledge_supersedes', 'knowledge-vaults', 'joined', 'document_artifact', 'knowledge-vaults', 'document_artifact', 'supersedes', true, 'Ground rule supersedes season book'),
  ('knowledge_owned', 'knowledge-vaults', 'joined', 'document_artifact', 'accounts-signin', 'person', 'owned_by', true, 'Notebook owned by member'),
  ('proactive_daysheet', 'proactive-ai', 'joined', 'task_schedule_trip', 'today-reminders', 'task_schedule_trip', 'due_for', true, 'Proactive DaySheet card'),
  ('open_ag_circle', 'open-ag', 'joined', 'person', 'accounts-signin', 'person', 'member_of', false, 'Connection string circle'),
  ('ingest_provenance', 'ingestion', 'joined', 'document_artifact', 'my-horses', 'animal', 'documents', false, 'Ingested paper trail')
on conflict (pathway_key) do nothing;

create or replace function horsegpt.knowledge_register_thing(p_id uuid, p_home text, p_owner uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null and coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if (select auth.uid()) is not null and p_owner is distinct from (select auth.uid()) and not horsegpt.is_admin() then
    raise exception 'Only an admin can do that' using errcode = '42501';
  end if;
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values (p_id, 'document_artifact', 'document', p_home, p_id::text, 'claimed', coalesce(p_owner, (select auth.uid())))
  on conflict (thing_uuid) do nothing;
  insert into core.uuid_redirects (old_uuid, canonical_uuid, action, snapshot, actor_uuid)
  values (p_id, p_id, 'split', jsonb_build_object('home', p_home), (select auth.uid()))
  on conflict (old_uuid) do nothing;
  return p_id;
end $$;
revoke all on function horsegpt.knowledge_register_thing(uuid, text, uuid) from public, anon;
grant execute on function horsegpt.knowledge_register_thing(uuid, text, uuid) to authenticated, service_role;
