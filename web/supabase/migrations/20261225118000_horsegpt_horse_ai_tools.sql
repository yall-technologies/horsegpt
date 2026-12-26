-- The AI's lookups and actions for one horse, as one row Admin can switch off or change (Admin > AI tools).
-- One new row only: no table, rule or existing row changes. It starts off, so the AI is sent what it is sent today, until its real answer test passes.
-- Undo: web/supabase/undo/UNDO_20261225118000_horsegpt_horse_ai_tools.sql
insert into horsegpt.ai_tool_registry (tool_key, app_id, risk_tier, enabled, hot_path, description, always_on, ai_tools, words, pages) values
  ('horse_story_and_sharing', 'my-horses', 'high_risk_write', false, false,
   'Read a horse''s story and pedigree, add to its story, follow a horse, make a card to share, report it missing',
   false,
   '{horse_timeline,explain_pedigree,horse_screen,add_milestone,write_horse_story,share_horse_card,report_horse_missing,follow_horse}',
   '{horse,mare,gelding,stallion,filly,colt,pedigree,inbre,sire,dam,milestone,story,missing,stolen,follow,hand over,caballo,yegua,potr,semental,historia,perdid,robad,seguir}',
   '{/horses}')
on conflict (tool_key) do nothing;
