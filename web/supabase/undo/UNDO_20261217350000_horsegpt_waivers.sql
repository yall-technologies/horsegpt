-- Undo 20261217350000_horsegpt_waivers.sql. Removes the waiver tables and functions (and any signatures in them:
-- export horsegpt.waiver_signatures first if any real member has signed).
drop function if exists horsegpt.waiver_sign(uuid, text, text, text);
drop function if exists horsegpt.waiver_form_save(uuid, uuid, text, text, text, boolean);
drop table if exists horsegpt.waiver_signatures;
drop table if exists horsegpt.waiver_forms;
