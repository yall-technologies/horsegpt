-- Undo 20261223086000: takes the names.review instruction back out. The "Ask the AI" button then says the AI didn't answer; nothing else changes.
begin;
delete from horsegpt.prompts where key = 'names.review';
commit;
