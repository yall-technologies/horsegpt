-- Undo of 20261226215900: run it after the undo of 20261226239000, which puts the shared functions back. No saved row changes.

drop function if exists horsegpt.riding_my_data();
drop function if exists horsegpt._line_short(jsonb);
