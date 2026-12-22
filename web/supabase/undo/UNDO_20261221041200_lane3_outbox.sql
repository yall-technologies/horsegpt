create or replace function horsegpt.lane3_emit_cascade(p_owner uuid, p_animal uuid, p_kind text, p_apps text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.lane3_cascade_events (owner_id, animal_id, cascade_kind, app_key)
  select p_owner, p_animal, p_kind, app from unnest(p_apps) as app
  on conflict (owner_id, cascade_kind, animal_id, app_key) do nothing;
end $$;
revoke all on function horsegpt.lane3_emit_cascade(uuid, uuid, text, text[]) from public, anon, authenticated;
drop table if exists core.outbox_events;
