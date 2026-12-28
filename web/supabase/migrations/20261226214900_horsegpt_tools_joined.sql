-- "Download my data": what the Tools app keeps about a member (tools_my_data). The lines it adds to the functions the apps share are in 20261226239000.
-- Additive; changes no saved row. Undo: web/supabase/undo/UNDO_20261226214900_horsegpt_tools_joined.sql

-- What the Tools app keeps about the signed-in member. Every row here is one only they can open.
create or replace function horsegpt.tools_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'stall_cards', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.created_at, x.id) from horsegpt.stall_cards x where x.user_id = v_me), '[]'),
    'arena_layouts', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.created_at, x.id) from horsegpt.arena_layouts x where x.user_id = v_me), '[]'),
    'emergency_contacts', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.sort, x.id) from horsegpt_lockbox.emergency_contacts x where x.user_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.tools_my_data() from public, anon, authenticated;
