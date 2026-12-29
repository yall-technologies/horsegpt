-- Undo for 20261226169991_horsegpt_uploads_together: takes away only what it added. The older functions it calls were never changed. Put the app's code from before it back first.
begin;
drop function if exists horsegpt.upload_create_many(jsonb, text, uuid, text, uuid, text, boolean);
commit;
