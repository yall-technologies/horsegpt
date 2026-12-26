-- Undoes 20261225139980. Put the older web version back first: the new one reads these rows.
-- Saved facts are never deleted here, so the care facts are retired: nobody sees them and the AI is not given them.
-- The pages they came from stay in the list of sources, which other facts may use too.
update horsegpt.known_facts set status = 'retired'
 where trust_level = 5 and created_via = 'admin' and subject_kind = 'other' and status <> 'retired'
   and subject_ref in ('Taking a horse''s pulse', 'Bringing a horse back to work', 'Hauling a horse', 'Horse body condition score', 'Deworming a horse', 'Colic in a horse', 'Horse in the heat');
delete from horsegpt.prompts where key = 'chat.care_facts';
delete from horsegpt.setting_definitions where key in ('chat_care_topics', 'chat_care_units', 'chat_care_dose_units', 'chat_care_index_words', 'chat_care_fine_words', 'chat_care_keep_words', 'chat_care_right_away', 'chat_check_rule_words');
delete from horsegpt.system_settings where key in ('chat_care_topics', 'chat_care_units', 'chat_care_dose_units', 'chat_care_index_words', 'chat_care_fine_words', 'chat_care_keep_words', 'chat_care_right_away', 'chat_check_rule_words');
