-- Undo of 20261226110300_horsegpt_papers_admin.sql. What admins changed with these stays, and so do its audit lines.
drop function if exists horsegpt.admin_rule_pages_due_now(text);
drop function if exists horsegpt.admin_import_job_set(text, boolean, integer, integer, text);
drop function if exists horsegpt.admin_paper_form_save(uuid, text, text, jsonb, boolean, text);
drop function if exists horsegpt.admin_paper_read_again(uuid, text);
drop function if exists horsegpt.admin_papers_overview();
drop function if exists horsegpt.papers_admin_check(text);
