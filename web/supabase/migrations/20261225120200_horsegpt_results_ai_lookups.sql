-- Three result lookups for the AI (recent form, my season, a chance of a check) as one row under Admin > AI tools. It starts off, so what
-- the AI is sent stays the same until an answer test with a real AI has passed and an admin turns the row on. Adds one row only.
-- Undo: supabase/undo/UNDO_20261225120200_horsegpt_results_ai_lookups.sql
insert into horsegpt.ai_tool_registry (tool_key, app_id, risk_tier, enabled, always_on, ai_tools, description) values
  ('result_records', 'results-standings', 'read', false, true, '{result_form,my_season,chance_of_check}', 'Works out recent form, a member''s own season and a chance of a check from published results')
on conflict (tool_key) do nothing;
