-- Three lookups for the AI (races to pick, a race and its horses, my picks) as one row under Admin > AI tools. It starts off, so what the AI is
-- sent stays the same until an answer test with a real AI has passed and an admin turns the row on. Adds one row only.
-- Undo: web/supabase/undo/UNDO_20261226040400_horsegpt_race_ai_lookups.sql
insert into horsegpt.ai_tool_registry (tool_key, app_id, risk_tier, enabled, always_on, ai_tools, description) values
  ('race_picks', 'racing-fan', 'read', false, true, '{race_list,race_look,my_race_picks}', 'Finds races members can pick for fun, explains one race from saved records, and reads a member''s own picks and points. Never odds, never a bet')
on conflict (tool_key) do nothing;
