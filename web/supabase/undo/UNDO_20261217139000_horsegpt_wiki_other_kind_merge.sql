drop trigger if exists known_facts_other_kind on horsegpt.known_facts;
drop function if exists horsegpt.known_facts_other_kind();
-- Moves back (optional): set kind 'other' again for rows logged by this change.
-- update horsegpt.known_facts f set subject_kind = 'other' from horsegpt.wiki_merge_log m
--  where m.fact_id = f.id and m.old_subject_ref like 'other:%' and m.action = 'moved';
-- update horsegpt.known_facts f set status = 'official' from horsegpt.wiki_merge_log m
--  where m.fact_id = f.id and m.old_subject_ref like 'other:%' and m.action = 'retired_duplicate';
