-- Undo of 20261217132000_horsegpt_wiki_subject_dedupe.sql (run as the database owner).
-- Move merged facts back first if you want the old spellings (kept in horsegpt.wiki_merge_log):
--   update horsegpt.known_facts f set subject_ref = l.old_subject_ref from horsegpt.wiki_merge_log l
--    where l.fact_id = f.id and l.action = 'moved';
--   update horsegpt.known_facts f set status = 'official' from horsegpt.wiki_merge_log l
--    where l.fact_id = f.id and l.action = 'retired_duplicate';   -- adjust to each fact's earlier status in known_facts_log
drop trigger if exists known_facts_one_spelling on horsegpt.known_facts;
drop function if exists horsegpt.known_facts_one_spelling();
-- wiki_subjects / wiki_stats: re-run the definitions from 20261217100000_horsegpt_horse_wiki_browse.sql
drop index if exists horsegpt.known_facts_subject_lower_idx;
-- drop table horsegpt.wiki_merge_log;  drop function horsegpt.wiki_subject_key(text), horsegpt.wiki_kind_group(text);
