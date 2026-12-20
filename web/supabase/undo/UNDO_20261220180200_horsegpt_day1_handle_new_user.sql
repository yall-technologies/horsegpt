-- Undo restores nothing destructive: the prior handle_new_user body stays in 20261218000001.
-- Re-apply of this undo is a no-op besides leaving the Day-1 body until a later replace.
select 1;
