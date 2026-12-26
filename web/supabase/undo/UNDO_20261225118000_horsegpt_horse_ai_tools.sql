-- Undo of 20261225118000_horsegpt_horse_ai_tools.sql. The AI goes back to the horse lookups it had before.
delete from horsegpt.ai_tool_registry where tool_key = 'horse_story_and_sharing';
