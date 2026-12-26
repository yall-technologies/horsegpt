-- A question that names one of the member's own horses ("When was Dusty's first show?") offers the AI that horse's lookups
-- and care log. The rows that load are the ones with the words "my horse" here; Admin > AI tools changes them.
-- Also everyday words for care that were missing. Two rows get words added; no word is taken away.
-- Undo: supabase/undo/UNDO_20261225139990_horsegpt_ai_own_horse_words.sql
update horsegpt.ai_tool_registry r set words = r.words || array(select w from unnest(a.words) w where w <> all (r.words))
  from (values
    ('check_horse_status', '{my horse}'::text[]),
    ('log_care_or_feed', '{my horse,shot,vaccin,worm,teeth,dentist,dental,hoof,shoeing,medicine,medicat,inyecci,diente,medicina}'::text[])
  ) a(tool_key, words) where r.tool_key = a.tool_key;
