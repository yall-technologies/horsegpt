-- Undo for 20261224219000_horsegpt_saved_facts_search.sql
drop function horsegpt.saved_facts_for(text, text[], integer);
drop index horsegpt.known_facts_words_idx;
delete from horsegpt.setting_definitions where key = 'saved_facts_reach';
delete from horsegpt.system_settings where key = 'saved_facts_reach';
