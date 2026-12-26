-- Undo of 20261226040400_horsegpt_race_ai_lookups.sql
delete from horsegpt.ai_tool_registry where tool_key = 'race_picks';
