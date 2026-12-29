-- Undo for 20261226169993_horsegpt_business_and_notebook_calls: takes away only what it added. The older functions it calls were never changed. Put the app's code from before it back first.
begin;
drop function if exists horsegpt.knowledge_notebook_add(text, text, text);
drop function if exists horsegpt.directory_page_summary(text);
commit;
