-- Undo for 20261219140000_horsegpt_my_horses_words.sql (My Horses E1 / W5). Removes the new check on animals, the
-- functions, the read rules and the switch. The words list and labels stay (unused); the old fixed checks never left.
drop trigger if exists animal_words_check on horsegpt.animals;
drop function if exists horsegpt.animal_words_check();
drop function if exists horsegpt.word_save(text, text, text, text, text[], boolean);
drop function if exists horsegpt.word_lists(text);
drop function if exists horsegpt.word_match(text, text, text);
drop function if exists horsegpt.word_fold(text);
drop policy if exists word_list_read on horsegpt.word_list;
drop policy if exists word_labels_read on horsegpt.word_labels;
delete from horsegpt.feature_switches where key = 'my_horses_words_on';
